/**
 * Les alertes d'e-mails dont la cause a disparu se ferment seules, et AUCUNE autre, sur un VRAI
 * Postgres (`pnpm test:integration tests/integration/emails-manuels`).
 *
 * Vrais : la base, la sonde `verifierSanteEmails`, le service d'alertes. Simulés : Redis, Telegram,
 * la veille des envois en cours. Refuse de tourner hors d'une base locale.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
});
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("next-auth", () => ({
  default: () => ({ auth: async () => null, handlers: {}, signIn: vi.fn(), signOut: vi.fn() }),
  AuthError: class extends Error {},
  CredentialsSignin: class extends Error {},
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));
vi.mock("@/server/notifications", () => ({
  notify: async () => ({ ok: true, channels: { telegram: "sent" } }),
}));
vi.mock("@/lib/redis", () => ({ redis: { get: async () => null, set: async () => "OK" } }));
vi.mock("../../../src/server/email/veille-reponses-en-cours", () => ({
  veillerReponsesEnCours: async () => ({
    enFileDepuisTrop: [],
    perduesCloses: [],
    interrompuesSansAlerte: [],
    mesureImpossible: true,
    redis: null,
  }),
  veillerEmailsManuels: async () => ({
    closes: [],
    tracesSansCloture: [],
    mesureImpossible: false,
  }),
}));

import { PrismaClient } from "../../../prisma/generated/client";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { verifierSanteEmails } from "../../../src/server/email/health";
import { creerOuDedup } from "../../../src/server/qualiopi/alertes/alertes-service";
import { cibleIdAlerteDepuisEmpreinte } from "../../../src/server/rgpd/constantes";

const db = new PrismaClient();
const JOUR = 86_400_000;
// Un an plus tard : les rebonds laissés par les autres fichiers (base partagée) sont hors fenêtre.
const T = new Date(Date.now() + 365 * 86_400_000);
const il = (jours: number) => new Date(T.getTime() - jours * JOUR);

const CODES = [
  "emails_rebonds",
  "email_rebond_dur",
  "emails_abandonnes_issue_inconnue",
  "offres_site_non_verifiees",
  "veille_inactive_j45",
];

const adresse = () => `f4b-${randomUUID().slice(0, 8)}@exemple.test`;
const cibleDe = (a: string) => cibleIdAlerteDepuisEmpreinte(hashEmailForLookup(a)!);

const crees = { logs: [] as string[], stagiaires: [] as string[], inscriptions: [] as string[] };

async function ligne(data: {
  recipient: string;
  status: "sent" | "bounced" | "pending" | "cancelled";
  bounceType?: string;
  bouncedAt?: Date;
  sentAt?: Date;
  createdAt?: Date;
  error?: string;
  entityType?: string;
  entityId?: string;
}) {
  const l = await db.emailLog.create({
    data: { template: "qualiopi-convocation", ...data },
    select: { id: true },
  });
  crees.logs.push(l.id);
  return l.id;
}

const alerte = (code: string, cibleId?: string, message = "Texte.") =>
  db.alerteSysteme.create({
    data: {
      code,
      niveau: "important",
      titre: "T",
      message,
      createdAt: il(20),
      ...(cibleId ? { cibleId, cibleType: "EmailLog" } : {}),
    },
  });

const relire = (id: string) => db.alerteSysteme.findUniqueOrThrow({ where: { id } });
const ouverte = (code: string, cibleId: string) =>
  db.alerteSysteme.findFirst({ where: { code, cibleId, resolue: false } });

/** Alerte d'une adresse rebondie il y a `jours` jours. */
async function rebondDur(jours = 10) {
  const a = adresse();
  await ligne({ recipient: a, status: "bounced", bounceType: "hard", bouncedAt: il(jours) });
  return { a, id: (await alerte("email_rebond_dur", cibleDe(a))).id };
}

async function menage() {
  await db.alerteSysteme.deleteMany({ where: { code: { in: CODES } } });
  await db.emailLog.deleteMany({ where: { id: { in: crees.logs } } });
  await db.emailOpposition.deleteMany({ where: { source: "essai-f4b" } });
  if (crees.inscriptions.length > 0) {
    await db.$transaction([
      db.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'"),
      db.enrollment.deleteMany({ where: { id: { in: crees.inscriptions } } }),
      db.trainee.deleteMany({ where: { id: { in: crees.stagiaires } } }),
    ]);
  }
}

beforeAll(() => {
  if (!/@(127\.0\.0\.1|localhost|postgres)[:/]/.test(process.env["DATABASE_URL"] ?? "")) {
    throw new Error("Base non locale : ce test refuse de tourner.");
  }
});
beforeEach(async () => {
  process.env["ZEPTOMAIL_WEBHOOK_KEY"] = "essai";
  await menage();
});
afterAll(async () => {
  await menage();
  await db.$disconnect();
});

describe("résumé « rejetés sur 24 h »", () => {
  it("se ferme quand la fenêtre est vide, même après un rebond temporaire ancien", async () => {
    const resume = await alerte("emails_rebonds");
    await ligne({
      recipient: adresse(),
      status: "bounced",
      bounceType: "soft",
      bouncedAt: il(10),
    });
    await verifierSanteEmails(T);
    expect(await relire(resume.id)).toMatchObject({ resolue: true });
  });

  it("reste tant qu'un rebond est dans la fenêtre", async () => {
    const resume = await alerte("emails_rebonds");
    await ligne({
      recipient: adresse(),
      status: "bounced",
      bounceType: "soft",
      bouncedAt: il(0.1),
    });
    await verifierSanteEmails(T);
    expect((await relire(resume.id)).resolue).toBe(false);
  });

  it("donne son alerte au rebond dur qui n'en avait pas avant de se fermer", async () => {
    const resume = await alerte("emails_rebonds");
    const a = adresse();
    await ligne({ recipient: a, status: "bounced", bounceType: "hard", bouncedAt: il(5) });
    await verifierSanteEmails(T);
    expect((await relire(resume.id)).resolue).toBe(true);
    const relais = await ouverte("email_rebond_dur", cibleDe(a));
    expect(relais).not.toBeNull();
    expect(relais?.message).not.toContain(a);
  });
});

describe("rebond définitif par adresse", () => {
  it("reste sans preuve, quel que soit son âge", async () => {
    const { a, id } = await rebondDur(200);
    // Un départ d'AVANT le rebond, et un autre trop récent pour prouver quoi que ce soit.
    await ligne({ recipient: a, status: "sent", sentAt: il(300) });
    await ligne({ recipient: a, status: "sent", sentAt: il(1) });
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(false);
  });

  it("se ferme quand un envoi plus récent est arrivé, et un nouveau rebond rouvre", async () => {
    const { a, id } = await rebondDur();
    await ligne({ recipient: a, status: "sent", sentAt: il(5) });
    await verifierSanteEmails(T);
    const fermee = await relire(id);
    expect(fermee.resolue).toBe(true);
    expect(fermee.message).toMatch(/^Texte\. Fermée le /);
    const reouverte = await creerOuDedup({
      code: "email_rebond_dur",
      niveau: "important",
      titre: "T",
      message: "Texte.",
      cibleId: cibleDe(a),
    });
    expect(reouverte).not.toBeNull();
  });

  it("reste si un rebond plus récent suit l'envoi", async () => {
    const { a, id } = await rebondDur();
    await ligne({ recipient: a, status: "sent", sentAt: il(6) });
    await ligne({ recipient: a, status: "bounced", bounceType: "hard", bouncedAt: il(4) });
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(false);
  });

  it("se ferme pour une adresse effacée, pas pour une simple opposition", async () => {
    const effacee = await rebondDur();
    const opposee = await rebondDur();
    for (const [r, date] of [
      [effacee, il(1)],
      [opposee, null],
    ] as const) {
      await db.emailOpposition.create({
        data: {
          emailHash: hashEmailForLookup(r.a)!,
          source: "essai-f4b",
          effacementDemandeLe: date,
        },
      });
    }
    await verifierSanteEmails(T);
    expect((await relire(effacee.id)).resolue).toBe(true);
    expect((await relire(opposee.id)).resolue).toBe(false);
  });

  it("se ferme quand le blocage a été levé", async () => {
    const a = adresse();
    await ligne({ recipient: a, status: "bounced", bounceType: "hard_leve", bouncedAt: il(10) });
    const { id } = await alerte("email_rebond_dur", cibleDe(a));
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(true);
  });

  it("adresse corrigée : se ferme si le même e-mail est arrivé à la nouvelle, sinon reste", async () => {
    const cas = async (arrive: boolean) => {
      const ancienne = adresse();
      const nouvelle = adresse();
      const [traineeId, inscription] = [randomUUID(), randomUUID()];
      crees.stagiaires.push(traineeId);
      crees.inscriptions.push(inscription);
      // Inscription minimale : la session n'existe pas, la sonde ne la lit pas.
      await db.$transaction([
        db.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'"),
        db.trainee.create({
          data: { id: traineeId, prenom: "Essai", nom: "F4B", email: nouvelle },
        }),
        db.enrollment.create({ data: { id: inscription, traineeId, sessionId: randomUUID() } }),
      ]);
      const lien = { entityType: "Enrollment", entityId: inscription };
      await ligne({
        recipient: ancienne,
        status: "bounced",
        bounceType: "hard",
        bouncedAt: il(10),
        ...lien,
      });
      if (arrive) await ligne({ recipient: nouvelle, status: "sent", sentAt: il(5), ...lien });
      return (await alerte("email_rebond_dur", cibleDe(ancienne))).id;
    };
    const corrigee = await cas(true);
    const sansEnvoi = await cas(false);
    await verifierSanteEmails(T);
    expect((await relire(corrigee)).resolue).toBe(true);
    expect((await relire(sansEnvoi)).resolue).toBe(false);
  });

  it("ne ferme rien quand les rebonds ne peuvent pas être détectés", async () => {
    const { a, id } = await rebondDur();
    await ligne({ recipient: a, status: "sent", sentAt: il(5) });
    delete process.env["ZEPTOMAIL_WEBHOOK_KEY"];
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(false);
  });
});

describe("issue inconnue", () => {
  const douteuse = () =>
    ligne({
      recipient: adresse(),
      status: "pending",
      createdAt: il(30),
      error: "[issue-inconnue] essai",
    });

  it.each(["sent", "cancelled"] as const)(
    "reste malgré son âge, puis se ferme quand la ligne passe « %s »",
    async (issue) => {
      const id = await douteuse();
      const a = await alerte("emails_abandonnes_issue_inconnue");
      await verifierSanteEmails(T);
      expect((await relire(a.id)).resolue).toBe(false);
      await db.emailLog.update({ where: { id }, data: { status: issue, error: null } });
      await verifierSanteEmails(T);
      expect((await relire(a.id)).resolue).toBe(true);
    },
  );
});

it("ne touche pas aux autres alertes actives", async () => {
  const autres = [await alerte("offres_site_non_verifiees"), await alerte("veille_inactive_j45")];
  await verifierSanteEmails(T);
  for (const a of autres) expect((await relire(a.id)).resolue).toBe(false);
});
