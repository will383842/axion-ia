/**
 * Les alertes d'e-mails dont la cause a disparu se ferment seules, et AUCUNE autre, sur un VRAI
 * Postgres (`pnpm test:integration tests/integration/emails-manuels`).
 *
 * Vrais : la base, la sonde `verifierSanteEmails`, le service d'alertes. Simulés : Redis, Telegram,
 * la veille des envois en cours. Refuse de tourner hors d'une base locale.
 */
import { createHmac, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const cles = vi.hoisted(() => {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
  return new Map<string, string>();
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
vi.mock("@/lib/redis", () => ({
  redis: {
    get: async (k: string) => cles.get(k) ?? null,
    set: async (k: string, v: string) => void cles.set(k, v),
  },
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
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

import { NextRequest } from "next/server";
import { PrismaClient } from "../../../prisma/generated/client";
import { POST } from "../../../src/app/api/zeptomail/webhook/route";
import { encryptPii } from "../../../src/lib/pii-crypto";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { prisma } from "../../../src/lib/prisma";
import { noterRebondSurAlerteOuverte } from "../../../src/server/email/fermeture-alertes-rebonds";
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

const crees = {
  logs: [] as string[],
  stagiaires: [] as string[],
  inscriptions: [] as string[],
  adresses: [] as string[],
};

async function ligne(data: {
  recipient: string;
  status: "sent" | "bounced" | "pending" | "cancelled";
  bounceType?: string;
  bouncedAt?: Date;
  sentAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
  error?: string;
  entityType?: string;
  entityId?: string;
}) {
  // Sauf précision, la ligne est créée au moment de son départ (envoi immédiat).
  const createdAt = data.createdAt ?? data.sentAt ?? data.bouncedAt;
  crees.adresses.push(data.recipient);
  const l = await db.emailLog.create({
    data: { template: "qualiopi-convocation", ...data, ...(createdAt ? { createdAt } : {}) },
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

/** E-mail écrit à la main qui a rebondi définitivement il y a `jours` jours. */
async function manuelRebondi(a: string, jours: number) {
  crees.adresses.push(a);
  await db.emailManuel.create({
    data: {
      cleIdempotence: randomUUID(),
      entiteType: "Client",
      entiteId: randomUUID(),
      destinataireChiffre: encryptPii(a),
      destinataireHash: hashEmailForLookup(a)!,
      destinataireNom: "Essai",
      expediteurNom: "Axion-IA.com",
      objet: "Essai",
      corpsSource: "Texte",
      corpsHtml: "<p>Texte</p>",
      corpsTexte: "Texte",
      messageId: `<${randomUUID()}@example.invalid>`,
      statut: "rebondi",
      rebondType: "hard",
      envoyeLe: il(jours),
      rebondiLe: il(jours),
      ecritParNom: "Essai F4B",
    },
  });
}

const APPEL = "zeptomail:webhook:dernier-appel";
const REFUS = "zeptomail:webhook:dernier-refus";

/** Appel à la vraie route ; `entete` nul : sans signature. */
async function appeler(corps: string, entete: string | null) {
  const res = await POST(
    new NextRequest("http://localhost/api/zeptomail/webhook", {
      method: "POST",
      headers: entete === null ? {} : { "producer-signature": entete },
      body: corps,
    }),
  );
  expect(res.status).toBe(200);
  // L'alerte est écrite sans être attendue par la route.
  await new Promise((r) => setTimeout(r, 300));
}

const signature = (corps: string, cle: string) => {
  const s = createHmac("sha256", cle).update(corps, "utf8").digest("base64");
  return `ts=${Date.now()};s=${encodeURIComponent(s)};s-algorithm=HmacSHA256`;
};

/** Le vrai webhook reçoit un rebond de POLITIQUE (rien sur l'existence de l'adresse). */
async function webhookRebondPolitique(a: string, survenuLe: Date, type = "hardbounce") {
  const corps = JSON.stringify({
    event_name: [type],
    event_message: [
      {
        email_info: { to: [{ email_address: { address: a } }] },
        event_data: [
          {
            details: [
              {
                reason: "550 5.7.1 message rejected due to local policy",
                time: survenuLe.toISOString(),
                bounced_recipient: a,
              },
            ],
          },
        ],
      },
    ],
  });
  await appeler(corps, signature(corps, "essai"));
}

/** Remplace une lecture Prisma pour UN appel, puis la rétablit. */
function uneFois(modele: object, lecture: string, a: (vraie: () => Promise<unknown>) => unknown) {
  const d = modele as Record<string, (q: unknown) => Promise<unknown>>;
  const vraie = d[lecture]!;
  d[lecture] = async (q: unknown) => {
    d[lecture] = vraie;
    return a(() => vraie.call(d, q)) as Promise<unknown>;
  };
}

/** Inscription minimale : la session n'existe pas, la sonde ne la lit pas. */
async function inscrire(email: string) {
  const [traineeId, inscription] = [randomUUID(), randomUUID()];
  crees.stagiaires.push(traineeId);
  crees.inscriptions.push(inscription);
  await db.$transaction([
    db.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'"),
    db.trainee.create({ data: { id: traineeId, prenom: "Essai", nom: "F4B", email } }),
    db.enrollment.create({ data: { id: inscription, traineeId, sessionId: randomUUID() } }),
  ]);
  return { entityType: "Enrollment", entityId: inscription };
}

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
  await db.emailLog.deleteMany({
    where: { OR: [{ id: { in: crees.logs } }, { recipient: { in: crees.adresses } }] },
  });
  await db.emailManuel.deleteMany({ where: { ecritParNom: "Essai F4B" } });
  cles.clear();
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
  // Par défaut : des appels signés arrivent, aucun n'a été refusé.
  cles.set(APPEL, il(0.5).toISOString());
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
    const a = adresse();
    const { id } = await alerte("email_rebond_dur", cibleDe(a));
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
    await ligne({
      recipient: a,
      status: "bounced",
      bounceType: "hard_leve",
      bouncedAt: il(10),
      updatedAt: il(9),
    });
    const { id } = await alerte("email_rebond_dur", cibleDe(a));
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(true);
  });

  it("adresse corrigée : se ferme si le même e-mail est arrivé à la nouvelle, sinon reste", async () => {
    const cas = async (arrive: boolean) => {
      const ancienne = adresse();
      const nouvelle = adresse();
      const lien = await inscrire(nouvelle);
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
    const a = adresse();
    const { id } = await alerte("email_rebond_dur", cibleDe(a));
    await ligne({ recipient: a, status: "sent", sentAt: il(5) });
    delete process.env["ZEPTOMAIL_WEBHOOK_KEY"];
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(false);
  });
});

describe("dans le doute, l'alerte reste ouverte", () => {
  /** Envoi programmé bien avant son départ : un rejet ne peut plus lui être rattaché. */
  const rappelProgramme = (a: string, jours: number) =>
    ligne({ recipient: a, status: "sent", sentAt: il(jours), createdAt: il(30) });

  it("un envoi programmé longtemps à l'avance ne prouve pas l'arrivée", async () => {
    const a = adresse();
    const { id } = await alerte("email_rebond_dur", cibleDe(a));
    await rappelProgramme(a, 5);
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(false);
  });

  it("ni l'arrivée à une adresse corrigée", async () => {
    const ancienne = adresse();
    const nouvelle = adresse();
    const lien = await inscrire(nouvelle);
    await ligne({
      recipient: ancienne,
      status: "bounced",
      bounceType: "hard",
      bouncedAt: il(10),
      ...lien,
    });
    await ligne({
      recipient: nouvelle,
      status: "sent",
      sentAt: il(5),
      createdAt: il(30),
      ...lien,
    });
    const { id } = await alerte("email_rebond_dur", cibleDe(ancienne));
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(false);
  });

  it("alerte ouverte, rejet non rattaché reçu par le webhook : l'envoi d'avant ne la ferme plus", async () => {
    const a = adresse();
    const { id } = await alerte("email_rebond_dur", cibleDe(a));
    await ligne({ recipient: a, status: "sent", sentAt: il(15) });
    await rappelProgramme(a, 8);
    await webhookRebondPolitique(a, new Date(il(8).getTime() + 60_000));
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(false);
  });

  it("blocage levé puis nouveau rejet non rattaché : l'alerte rouverte reste", async () => {
    const a = adresse();
    const h = (n: number) => new Date(Date.now() - n * 3600_000);
    await ligne({
      recipient: a,
      status: "bounced",
      bounceType: "hard_leve",
      bouncedAt: h(48),
      updatedAt: h(24),
    });
    await webhookRebondPolitique(a, new Date());
    const rouverte = await ouverte("email_rebond_dur", cibleDe(a));
    expect(rouverte).not.toBeNull();
    await verifierSanteEmails(new Date(Date.now() + JOUR));
    expect((await relire(rouverte!.id)).resolue).toBe(false);
  });

  it.each(["journal", "manuel"] as const)(
    "adresse encore bloquée (%s) : un envoi plus récent ne ferme pas",
    async (source) => {
      const a = adresse();
      if (source === "journal") {
        await ligne({ recipient: a, status: "bounced", bounceType: "hard", bouncedAt: il(10) });
      } else await manuelRebondi(a, 10);
      const { id } = await alerte("email_rebond_dur", cibleDe(a));
      await ligne({ recipient: a, status: "sent", sentAt: il(5) });
      await verifierSanteEmails(T);
      expect((await relire(id)).resolue).toBe(false);
    },
  );

  it("adresse du domaine d'envoi, jamais bloquée : un envoi plus récent ferme", async () => {
    const a = `f4b-${randomUUID().slice(0, 8)}@axion-ia.com`;
    await ligne({ recipient: a, status: "bounced", bounceType: "hard", bouncedAt: il(10) });
    const { id } = await alerte("email_rebond_dur", cibleDe(a));
    await ligne({ recipient: a, status: "sent", sentAt: il(5) });
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(true);
  });

  it("blocage levé sur le journal mais rejet d'un e-mail écrit à la main : reste", async () => {
    const a = adresse();
    await ligne({
      recipient: a,
      status: "bounced",
      bounceType: "hard_leve",
      bouncedAt: il(11),
      updatedAt: il(9),
    });
    await manuelRebondi(a, 12);
    const { id } = await alerte("email_rebond_dur", cibleDe(a));
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(false);
  });

  it("adresse corrigée mais rejet d'un e-mail écrit à la main : reste", async () => {
    const ancienne = adresse();
    const nouvelle = adresse();
    const lien = await inscrire(nouvelle);
    await ligne({
      recipient: ancienne,
      status: "bounced",
      bounceType: "hard",
      bouncedAt: il(10),
      ...lien,
    });
    await ligne({ recipient: nouvelle, status: "sent", sentAt: il(5), ...lien });
    await manuelRebondi(ancienne, 12);
    const { id } = await alerte("email_rebond_dur", cibleDe(ancienne));
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(false);
  });

  it("l'alerte donnée par le résumé est datée du rejet, pas du passage", async () => {
    // Dates réelles : la base date l'alerte créée à l'heure du passage.
    const ago = (j: number) => new Date(Date.now() - j * JOUR);
    const resume = await alerte("emails_rebonds");
    await db.alerteSysteme.update({ where: { id: resume.id }, data: { createdAt: ago(10) } });
    const a = `f4b-${randomUUID().slice(0, 8)}@axion-ia.com`;
    await ligne({ recipient: a, status: "bounced", bounceType: "hard", bouncedAt: ago(10) });
    await ligne({ recipient: a, status: "sent", sentAt: ago(5) });
    // Deux jours plus tard : les rejets du jour laissés par d'autres fichiers sont hors fenêtre.
    await verifierSanteEmails(new Date(Date.now() + 2 * JOUR));
    const relais = await db.alerteSysteme.findFirstOrThrow({
      where: { code: "email_rebond_dur", cibleId: cibleDe(a) },
    });
    expect(relais.resolue).toBe(true);
  });

  it("signature refusée puis réparée : seuls comptent les envois partis après le refus", async () => {
    cles.set(REFUS, il(4).toISOString());
    const a = adresse();
    const { id } = await alerte("email_rebond_dur", cibleDe(a));
    await ligne({ recipient: a, status: "sent", sentAt: il(5) });
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(false);
    await ligne({ recipient: a, status: "sent", sentAt: il(3.5) });
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(true);
  });

  it("de même pour un e-mail écrit à la main et pour une adresse corrigée", async () => {
    cles.set(REFUS, il(4).toISOString());
    const manuel = adresse();
    await manuelRebondi(manuel, 6);
    await db.emailManuel.updateMany({
      where: { destinataireHash: hashEmailForLookup(manuel)! },
      data: { statut: "envoye", rebondType: null, rebondiLe: null },
    });
    const parMain = (await alerte("email_rebond_dur", cibleDe(manuel))).id;
    const ancienne = adresse();
    const nouvelle = adresse();
    const lien = await inscrire(nouvelle);
    await ligne({
      recipient: ancienne,
      status: "bounced",
      bounceType: "hard",
      bouncedAt: il(10),
      ...lien,
    });
    await ligne({ recipient: nouvelle, status: "sent", sentAt: il(5), ...lien });
    const corrigee = (await alerte("email_rebond_dur", cibleDe(ancienne))).id;
    await verifierSanteEmails(T);
    expect((await relire(parMain)).resolue).toBe(false);
    expect((await relire(corrigee)).resolue).toBe(false);
  });

  it("résumé : reste tant qu'un refus a moins de 24 h, puis se ferme", async () => {
    const resume = await alerte("emails_rebonds");
    cles.set(REFUS, il(0.5).toISOString());
    await verifierSanteEmails(T);
    expect((await relire(resume.id)).resolue).toBe(false);
    cles.set(REFUS, il(2).toISOString());
    await verifierSanteEmails(T);
    expect((await relire(resume.id)).resolue).toBe(true);
  });

  it("aucun appel signé connu : le silence ne prouve rien", async () => {
    cles.delete(APPEL);
    const resume = await alerte("emails_rebonds");
    const a = adresse();
    const { id } = await alerte("email_rebond_dur", cibleDe(a));
    await ligne({ recipient: a, status: "sent", sentAt: il(5) });
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(false);
    expect((await relire(resume.id)).resolue).toBe(false);
  });

  it("la route date un refus signé faux, pas un appel sans signature", async () => {
    await appeler("{}", null);
    expect(cles.has(REFUS)).toBe(false);
    await appeler("{}", signature("{}", "autre-cle"));
    expect(cles.has(REFUS)).toBe(true);
  });

  it("un rejet ancien livré en retard ne recule pas la date", async () => {
    const a = adresse();
    const { id } = await alerte("email_rebond_dur", cibleDe(a));
    await ligne({ recipient: a, status: "sent", sentAt: il(22) });
    await noterRebondSurAlerteOuverte(cibleDe(a), il(25));
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(false);
  });

  it("un rejet temporaire non rattaché est daté aussi", async () => {
    const a = adresse();
    const { id } = await alerte("email_rebond_dur", cibleDe(a));
    await ligne({ recipient: a, status: "sent", sentAt: il(15) });
    await rappelProgramme(a, 8);
    await webhookRebondPolitique(a, new Date(il(8).getTime() + 60_000), "softbounce");
    await verifierSanteEmails(T);
    expect((await relire(id)).resolue).toBe(false);
  });

  it("alerte fermée pendant la réception d'un rejet : une nouvelle est ouverte", async () => {
    const a = adresse();
    const { id } = await alerte("email_rebond_dur", cibleDe(a));
    const vraie = await relire(id);
    // La route croit l'alerte ouverte ; la sonde la ferme juste après cette lecture.
    uneFois(prisma.alerteSysteme, "findFirst", async () => {
      await db.alerteSysteme.update({
        where: { id },
        data: { resolue: true, resolueAt: new Date(), message: "Texte. Fermée." },
      });
      return vraie;
    });
    await webhookRebondPolitique(a, new Date());
    expect(await ouverte("email_rebond_dur", cibleDe(a))).not.toBeNull();
  });

  it("rejet daté pendant le passage de la sonde : l'alerte reste", async () => {
    const a = adresse();
    const { id } = await alerte("email_rebond_dur", cibleDe(a));
    await ligne({ recipient: a, status: "sent", sentAt: il(5) });
    // Lue par la fermeture après les alertes, avant leur écriture.
    let note = false;
    uneFois(prisma.emailManuel, "findMany", async (lire) => {
      await noterRebondSurAlerteOuverte(cibleDe(a), il(1));
      note = true;
      return lire();
    });
    await verifierSanteEmails(T);
    expect(note).toBe(true);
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
