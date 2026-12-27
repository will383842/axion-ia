/**
 * Lot 6 — veille des e-mails écrits à la main restés `en_file`, sur un VRAI Postgres
 * (`pnpm test:integration tests/integration/emails-manuels`).
 *
 * Vrais : la base, la sonde `verifierSanteEmails`, les alertes, le rejeu. Simulés : BullMQ, Redis,
 * Telegram. Ménage : seuls les e-mails et les alertes créés ici sont retirés, par identifiant.
 * Refuse de tourner hors d'une base locale.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
  return {
    env: { EMAIL_MANUEL_ACTIF: "true" as string | undefined },
    jobs: new Map<string, string>(),
    cles: new Map<string, { valeur: string; pttl: number }>(),
    pannes: { file: "ok" as "ok" | "panne" | "muet", redis: "ok" as "ok" | "get" | "pttl" },
    ajouts: vi.fn(),
    lectures: vi.fn(),
    apresAlerte: null as null | (() => Promise<unknown>),
    avantVerrou: null as null | (() => Promise<unknown>),
    notify: vi.fn(async (_n: unknown) => ({ ok: true, channels: { telegram: "sent" } })),
  };
});

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
// La sonde tire `next-auth` par ses dépendances ; il ne se charge pas sous Vitest.
vi.mock("next-auth", () => ({
  default: () => ({ auth: async () => null, handlers: {}, signIn: vi.fn(), signOut: vi.fn() }),
  AuthError: class extends Error {},
  CredentialsSignin: class extends Error {},
}));
vi.mock("next-auth/providers/credentials", () => ({ default: () => ({}) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/env", () => ({ env: h.env }));
// Vrai service d'alertes ; `apresAlerte` (une fois) fait bouger la ligne entre trace et écriture.
vi.mock("@/server/qualiopi/alertes/alertes-service", async (vraiModule) => {
  const vrai =
    await vraiModule<typeof import("../../../src/server/qualiopi/alertes/alertes-service")>();
  return {
    ...vrai,
    creerOuActualiser: async (e: Parameters<typeof vrai.creerOuActualiser>[0]) => {
      const r = await vrai.creerOuActualiser(e);
      const suite = h.apresAlerte;
      if (e.code === "emails_manuels_interrompus" && suite) {
        h.apresAlerte = null;
        await suite();
      }
      return r;
    },
  };
});
vi.mock("@/server/notifications", () => ({ notify: (n: unknown) => h.notify(n) }));
vi.mock("@/lib/redis", () => ({
  redis: {
    get: async (k: string) => {
      h.lectures(k);
      if (h.avantVerrou && k.startsWith("verrou:")) await h.avantVerrou();
      if (h.pannes.redis === "get") throw new Error("redis coupé");
      return h.cles.get(k)?.valeur ?? null;
    },
    pttl: async (k: string) => {
      if (h.pannes.redis === "pttl") throw new Error("redis coupé");
      return h.cles.get(k)?.pttl ?? -2;
    },
    info: async (s: string) =>
      s === "memory" ? "maxmemory_policy:noeviction\r\n" : "aof_enabled:1\r\n",
    set: async () => "OK",
  },
}));
vi.mock("@/server/queue/queues", () => ({
  emailsQueue: {
    getJob: async (id: string) => {
      h.lectures(id);
      if (h.pannes.file === "panne") throw new Error("file injoignable");
      if (h.pannes.file === "muet") return new Promise<never>(() => {});
      const etat = h.jobs.get(id);
      return etat === undefined ? null : { id, getState: async () => etat };
    },
    getJobs: async () => [],
    add: h.ajouts,
  },
  enqueueEmail: h.ajouts,
}));

import { PrismaClient } from "../../../prisma/generated/client";
import { normaliserCibleId } from "../../../src/lib/alertes/cible-id";
import {
  MOTIF_ISSUE_INCONNUE,
  MOTIF_MANUEL_TROP_ANCIEN,
  TTL_MARQUEUR_ENVOYE_SEC,
  cleMarqueurEnvoiReponse,
  cleVerrouEnvoiReponse,
} from "../../../src/lib/email/reponse-manuelle-etat";
import { encryptPii } from "../../../src/lib/pii-crypto";
import { hashEmailForLookup } from "../../../src/lib/security/email-hash";
import { idJobEmailManuel, rejouerEmailManuel } from "../../../src/server/email-manuel/envoyer";
import { verifierSanteEmails } from "../../../src/server/email/health";
import {
  MOTIF_MANUEL_JAMAIS_PARTI,
  idTacheEmailManuel,
  veillerEmailsManuels,
} from "../../../src/server/email/veille-reponses-en-cours";

const db = new PrismaClient();
const NOM = "Camille Fictive";
let auteur: string;
/** Messages créés ici : le ménage final ne retire qu'eux et leurs alertes. */
const crees: string[] = [];

const ilYa = (min: number) => new Date(Date.now() - min * 60_000);

async function enFile(age = 120) {
  const adresse = `p-${randomUUID()}@exemple-fictif.fr`;
  const l = await db.emailManuel.create({
    data: {
      cleIdempotence: randomUUID(),
      entiteType: "Client",
      entiteId: randomUUID(),
      destinataireChiffre: encryptPii(adresse),
      destinataireHash: hashEmailForLookup(adresse)!,
      destinataireNom: NOM,
      expediteurNom: "Axion-IA.com",
      objet: "Objet confidentiel",
      corpsSource: "Texte",
      corpsHtml: "<p>Texte</p>",
      corpsTexte: "Texte",
      messageId: `<${randomUUID()}@example.invalid>`,
      statut: "en_file",
      tentatives: 1,
      misEnFileLe: ilYa(age),
      modifieLe: ilYa(age),
      ecritParId: auteur,
      ecritParNom: "Test lot 6",
    },
  });
  crees.push(l.id);
  return { id: l.id, adresse };
}

const ligne = (id: string) => db.emailManuel.findUniqueOrThrow({ where: { id } });
const reessayer = (id: string) =>
  rejouerEmailManuel({
    acteur: { id: auteur, role: "admin", nom: "Test lot 6" },
    emailManuelId: id,
  });
const job = (id: string, etat: string) => h.jobs.set(idJobEmailManuel(id, 1), etat);
const verrou = (id: string) =>
  h.cles.set(cleVerrouEnvoiReponse("email-manuel", id), { valeur: "j-1-1", pttl: 3_600_000 });
const marqueur = (id: string, ageMs = 3_600_000) =>
  h.cles.set(cleMarqueurEnvoiReponse("email-manuel", id), {
    valeur: `<relais-${id}>`,
    pttl: TTL_MARQUEUR_ENVOYE_SEC * 1000 - ageMs,
  });
const alertesDe = (id: string) =>
  db.alerteSysteme.findMany({
    where: { code: "emails_manuels_interrompus", cibleId: normaliserCibleId(`${id}:1`) },
  });

beforeAll(async () => {
  if (!/@(localhost|127\.0\.0\.1|postgres)[:/]/.test(process.env["DATABASE_URL"] ?? "")) {
    throw new Error("base non locale : ce test écrit des lignes");
  }
  const u = await db.adminUser.create({
    data: {
      name: "Test lot 6",
      email: `l6-${randomUUID()}@example.invalid`,
      passwordHash: "inutilisable",
      role: "admin",
      status: "suspended",
    },
  });
  auteur = u.id;
});
afterAll(async () => {
  const cibles = crees.flatMap((id) => [1, 2, 3].map((n) => normaliserCibleId(`${id}:${n}`)));
  await db.alerteSysteme.deleteMany({
    where: { code: "emails_manuels_interrompus", cibleId: { in: cibles } },
  });
  await db.emailManuel.deleteMany({ where: { id: { in: crees } } });
  await db.$disconnect();
});
beforeEach(() => {
  h.env.EMAIL_MANUEL_ACTIF = "true";
  h.pannes.file = "ok";
  h.pannes.redis = "ok";
  h.apresAlerte = null;
  h.avantVerrou = null;
  h.ajouts.mockClear();
  h.lectures.mockClear();
  h.notify.mockClear();
});

describe("lot 6 — veille des e-mails manuels en file", () => {
  it("1. ni tâche, ni verrou, ni marqueur : echec rejouable, une seule alerte, sans personne", async () => {
    const e = await enFile();
    await verifierSanteEmails();
    const l = await ligne(e.id);
    expect(l).toMatchObject({ statut: "echec", motif: MOTIF_MANUEL_JAMAIS_PARTI, tentatives: 1 });
    expect(l.echecLe).not.toBeNull();
    await verifierSanteEmails();
    const alertes = await alertesDe(e.id);
    expect(alertes).toHaveLength(1);
    const texte = JSON.stringify([alertes, h.notify.mock.calls]);
    expect(texte).toContain(e.id);
    for (const prive of [e.adresse, NOM, "Objet confidentiel"]) expect(texte).not.toContain(prive);
    // Telegram : une seule fois, même après un second passage.
    const [alerte] = alertes;
    expect((alerte!.metadata as { annoncee?: boolean }).annoncee).toBe(true);
    h.notify.mockClear();
    await verifierSanteEmails();
    expect(JSON.stringify(h.notify.mock.calls)).not.toContain(e.id);
    expect(h.ajouts).not.toHaveBeenCalled();
  });

  it.each(["waiting", "delayed", "active", "prioritized", "paused"])(
    "2. tâche vivante (%s) : rien, même avec un verrou et un marqueur",
    async (etat) => {
      const e = await enFile();
      job(e.id, etat);
      verrou(e.id);
      marqueur(e.id);
      const avant = await ligne(e.id);
      await verifierSanteEmails();
      expect(await ligne(e.id)).toEqual(avant);
      expect(await alertesDe(e.id)).toHaveLength(0);
    },
  );

  it("3. marqueur présent (verrou compris) : réparée en envoye, datée du marqueur", async () => {
    const e = await enFile();
    verrou(e.id);
    marqueur(e.id);
    await verifierSanteEmails();
    const l = await ligne(e.id);
    expect(l).toMatchObject({ statut: "envoye", idRelais: `<relais-${e.id}>`, motif: null });
    expect(Math.abs(l.envoyeLe!.getTime() - ilYa(60).getTime())).toBeLessThan(30_000);
    expect(await alertesDe(e.id)).toHaveLength(0);
  });

  it("4. verrou sans marqueur : issue inconnue, et « Réessayer » la refuse", async () => {
    const e = await enFile();
    verrou(e.id);
    await verifierSanteEmails();
    expect(await ligne(e.id)).toMatchObject({ statut: "echec", motif: MOTIF_ISSUE_INCONNUE });
    expect(await alertesDe(e.id)).toHaveLength(1);
    const r = await reessayer(e.id);
    expect(r).toMatchObject({ ok: false, refus: "issue_inconnue" });
    expect(h.ajouts).not.toHaveBeenCalled();
  });

  it.each(["panne", "get", "pttl"] as const)(
    "5. lecture impossible (%s) : AUCUNE écriture, pour aucune ligne",
    async (panne) => {
      const perdue = await enFile(300);
      const partie = await enFile(290);
      marqueur(partie.id);
      const avant = [await ligne(perdue.id), await ligne(partie.id)];
      if (panne === "panne") h.pannes.file = "panne";
      else h.pannes.redis = panne;
      const r = await veillerEmailsManuels(new Date());
      expect(r.mesureImpossible).toBe(true);
      expect(r.reparees).toBe(0);
      expect([await ligne(perdue.id), await ligne(partie.id)]).toEqual(avant);
      expect(await alertesDe(perdue.id)).toHaveLength(0);
    },
  );

  it("5 bis. file muette : rendue au bout du délai, aucune écriture", async () => {
    const e = await enFile();
    h.pannes.file = "muet";
    const r = await veillerEmailsManuels(new Date());
    expect(r.mesureImpossible).toBe(true);
    expect((await ligne(e.id)).statut).toBe("en_file");
  }, 20_000);

  it.each(["failed", "unknown", "completed"])(
    "6. tâche %s : verrou et marqueur décident, jamais de remise en file",
    async (etat) => {
      const rien = await enFile();
      const sous = await enFile();
      const parti = await enFile();
      for (const e of [rien, sous, parti]) job(e.id, etat);
      verrou(sous.id);
      marqueur(parti.id);
      await verifierSanteEmails();
      // État inconnu : « Réessayer » tient la tâche pour vivante, on ne promet donc rien.
      expect(await ligne(rien.id)).toMatchObject({
        statut: "echec",
        motif: etat === "unknown" ? MOTIF_ISSUE_INCONNUE : MOTIF_MANUEL_JAMAIS_PARTI,
      });
      if (etat === "unknown") {
        expect(await reessayer(rien.id)).toMatchObject({ ok: false, refus: "issue_inconnue" });
      }
      expect(await reessayer(sous.id)).toMatchObject({ ok: false, refus: "issue_inconnue" });
      expect(await ligne(sous.id)).toMatchObject({ statut: "echec", motif: MOTIF_ISSUE_INCONNUE });
      expect((await ligne(parti.id)).statut).toBe("envoye");
      expect(h.ajouts).not.toHaveBeenCalled();
    },
  );

  it("plus de 23 h, ni verrou ni marqueur : issue inconnue, « Réessayer » refusé", async () => {
    const e = await enFile(25 * 60);
    job(e.id, "failed");
    await verifierSanteEmails();
    expect(await ligne(e.id)).toMatchObject({ statut: "echec", motif: MOTIF_ISSUE_INCONNUE });
    expect(await reessayer(e.id)).toMatchObject({ ok: false, refus: "issue_inconnue" });
    expect(h.ajouts).not.toHaveBeenCalled();
  });

  it("issue inconnue écrite pendant le passage : l'alerte reste ouverte et le dit", async () => {
    const e = await enFile();
    h.apresAlerte = () =>
      db.emailManuel.update({
        where: { id: e.id },
        data: { statut: "echec", motif: MOTIF_ISSUE_INCONNUE, modifieLe: new Date() },
      });
    await verifierSanteEmails();
    const alertes = await alertesDe(e.id);
    expect(alertes).toHaveLength(1);
    expect(alertes[0]).toMatchObject({ resolue: false });
    expect(alertes[0]!.titre).toContain("à vérifier dans ZeptoMail");
    expect(alertes[0]!.message).not.toContain("Rien n'est parti");
  });

  it("ligne bougée mais restée en file : close au passage suivant avec une alerte ouverte", async () => {
    const e = await enFile();
    h.apresAlerte = () =>
      db.emailManuel.update({ where: { id: e.id }, data: { modifieLe: ilYa(90) } });
    await verifierSanteEmails();
    expect((await ligne(e.id)).statut).toBe("en_file");
    expect((await alertesDe(e.id)).filter((a) => !a.resolue)).toHaveLength(0);
    await verifierSanteEmails();
    expect((await ligne(e.id)).statut).toBe("echec");
    expect((await alertesDe(e.id)).filter((a) => !a.resolue)).toHaveLength(1);
  });

  const ecriteApresTrace = async (data: { statut: string; motif: string }) => {
    const e = await enFile();
    h.apresAlerte = () =>
      db.emailManuel.update({ where: { id: e.id }, data: { ...data, modifieLe: new Date() } });
    await verifierSanteEmails();
    return alertesDe(e.id);
  };

  it("deux passages croisés : « jamais parti » déjà écrit, l'alerte reste ouverte", async () => {
    const alertes = await ecriteApresTrace({ statut: "echec", motif: MOTIF_MANUEL_JAMAIS_PARTI });
    expect(alertes).toHaveLength(1);
    expect(alertes[0]).toMatchObject({ resolue: false });
  });

  it("ligne retenue en issue inconnue : l'alerte reste ouverte et le dit", async () => {
    const alertes = await ecriteApresTrace({ statut: "retenu", motif: MOTIF_ISSUE_INCONNUE });
    expect(alertes).toHaveLength(1);
    expect(alertes[0]).toMatchObject({ resolue: false });
    expect(alertes[0]!.titre).toContain("à vérifier dans ZeptoMail");
  });

  it("ligne qui n'a plus rien à signaler : fermée, et la relecture ne la rouvre pas", async () => {
    const alertes = await ecriteApresTrace({ statut: "brouillon", motif: "autre chose" });
    expect(alertes).toHaveLength(1);
    expect(alertes[0]).toMatchObject({ resolue: true });
    expect(alertes[0]!.message).toContain("la ligne avait changé");
  });

  it("même e-mail, même jour : « à vérifier » est annoncé après « jamais parti »", async () => {
    const e = await enFile();
    const cles = () =>
      (h.notify.mock.calls as unknown as [{ dedupKey: string }][])
        .map(([n]) => n.dedupKey)
        .filter((k) => k.includes(normaliserCibleId(`${e.id}:1`)));
    await verifierSanteEmails();
    const premiere = cles();
    expect(premiere).toHaveLength(1);
    h.notify.mockClear();
    await db.emailManuel.update({
      where: { id: e.id },
      data: { statut: "en_file", motif: null, echecLe: null },
    });
    verrou(e.id);
    await verifierSanteEmails();
    expect(cles()).toHaveLength(1);
    expect(cles()[0]).not.toBe(premiere[0]);
  });

  it("l'âge se juge à l'heure de la lecture du verrou, pas au début du passage", async () => {
    const e = await enFile();
    await db.emailManuel.update({
      where: { id: e.id },
      data: { misEnFileLe: new Date(Date.now() - (23 * 3600_000 - 1_000)) },
    });
    h.avantVerrou = () => new Promise((r) => setTimeout(r, 1_500));
    await veillerEmailsManuels(new Date());
    expect(await ligne(e.id)).toMatchObject({ statut: "echec", motif: MOTIF_ISSUE_INCONNUE });
  }, 30_000);

  /** Ligne close en issue inconnue par le worker : aucune alerte n'a été écrite. */
  async function closeParLeWorker() {
    const e = await enFile();
    await db.emailManuel.update({
      where: { id: e.id },
      data: {
        statut: "echec",
        echecLe: new Date(),
        motif: MOTIF_MANUEL_TROP_ANCIEN,
        modifieLe: new Date(),
      },
    });
    return e;
  }

  it("echec en issue inconnue sans alerte : une alerte, une seule après deux passages", async () => {
    const e = await closeParLeWorker();
    const avant = await ligne(e.id);
    await verifierSanteEmails();
    const [premiere] = await alertesDe(e.id);
    expect(premiere!.titre).toContain("à vérifier dans ZeptoMail");
    expect(JSON.stringify(h.notify.mock.calls)).toContain(e.id);
    h.notify.mockClear();
    await verifierSanteEmails();
    expect(await alertesDe(e.id)).toHaveLength(1);
    expect(JSON.stringify(h.notify.mock.calls)).not.toContain(e.id);
    expect(await ligne(e.id)).toEqual(avant);
    expect(h.ajouts).not.toHaveBeenCalled();
  });

  it("déjà signalée : le second passage ne la reprend pas dans son lot", async () => {
    const e = await closeParLeWorker();
    await verifierSanteEmails();
    const tracer = vi.fn(
      async (
        lot: import("../../../src/server/email/veille-reponses-en-cours").EmailManuelSignale[],
      ) => lot,
    );
    const r = await veillerEmailsManuels(new Date(), { tracer });
    expect(r.signalees.map((s) => s.emailManuelId)).not.toContain(e.id);
    expect(JSON.stringify(tracer.mock.calls)).not.toContain(e.id);
  });

  it("le motif « resté trop longtemps » est repris par l'alerte", async () => {
    const e = await closeParLeWorker();
    await verifierSanteEmails();
    const [alerte] = await alertesDe(e.id);
    expect(alerte!.message).toContain("Resté trop longtemps en attente");
  });

  it("ligne retenue puis notée « issue inconnue », sans date d'échec : une alerte", async () => {
    const e = await enFile();
    await db.emailManuel.update({
      where: { id: e.id },
      data: { statut: "retenu", motif: MOTIF_ISSUE_INCONNUE, modifieLe: new Date() },
    });
    await verifierSanteEmails();
    const alertes = await alertesDe(e.id);
    expect(alertes).toHaveLength(1);
    expect(alertes[0]!.titre).toContain("à vérifier dans ZeptoMail");
    expect((await ligne(e.id)).statut).toBe("retenu");
  });

  it("alerte fermée à la main : pas de seconde alerte pour la même mise en file", async () => {
    const e = await closeParLeWorker();
    await verifierSanteEmails();
    const [a] = await alertesDe(e.id);
    await db.alerteSysteme.update({
      where: { id: a!.id },
      data: { resolue: true, resolueAt: new Date() },
    });
    await verifierSanteEmails();
    expect(await alertesDe(e.id)).toHaveLength(1);
  });

  it("remis en file depuis la trace : l'alerte précédente se ferme, la nouvelle a la sienne", async () => {
    const e = await enFile();
    h.apresAlerte = () =>
      db.emailManuel.update({
        where: { id: e.id },
        data: {
          statut: "echec",
          echecLe: new Date(),
          tentatives: 2,
          motif: MOTIF_ISSUE_INCONNUE,
          modifieLe: new Date(),
        },
      });
    await verifierSanteEmails();
    const [ancienne] = await alertesDe(e.id);
    expect(ancienne).toMatchObject({ resolue: true });
    const nouvelles = await db.alerteSysteme.findMany({
      where: { code: "emails_manuels_interrompus", cibleId: normaliserCibleId(`${e.id}:2`) },
    });
    expect(nouvelles).toHaveLength(1);
    expect(nouvelles[0]).toMatchObject({ resolue: false });
  });

  it("moins de 30 min : ni lue ni touchée", async () => {
    const e = await enFile(29);
    await verifierSanteEmails();
    expect((await ligne(e.id)).statut).toBe("en_file");
    expect(h.lectures.mock.calls.flat().join()).not.toContain(e.id);
  });

  it.each([
    ["rejouée entre-temps", { tentatives: 2 }],
    ["modifiée entre-temps", { modifieLe: new Date() }],
  ])("ligne %s : rien n'est écrit", async (_nom, changement) => {
    const e = await enFile();
    const r = await veillerEmailsManuels(new Date(), {
      tracer: async (lot) => {
        await db.emailManuel.update({ where: { id: e.id }, data: changement });
        return lot;
      },
    });
    expect((await ligne(e.id)).statut).toBe("en_file");
    expect(r.tracesSansCloture.map((x) => x.emailManuelId)).toContain(e.id);
    expect(r.closes.map((x) => x.emailManuelId)).not.toContain(e.id);
  });

  it("trace impossible : la ligne n'est pas close", async () => {
    const e = await enFile();
    await veillerEmailsManuels(new Date(), { tracer: async () => [] });
    expect((await ligne(e.id)).statut).toBe("en_file");
  });

  it("interrupteur éteint : une ligne déjà en file reste surveillée", async () => {
    h.env.EMAIL_MANUEL_ACTIF = undefined;
    const e = await enFile();
    await verifierSanteEmails();
    expect((await ligne(e.id)).statut).toBe("echec");
  });

  it("aucune ligne ancienne : ni file, ni Redis, ni alerte", async () => {
    const r = await veillerEmailsManuels(new Date(Date.now() - 365 * 86_400_000));
    expect(h.lectures).not.toHaveBeenCalled();
    expect(r).toMatchObject({ closes: [], reparees: 0, mesureImpossible: false });
  });

  it("l'identifiant de tâche est celui de l'envoi", () => {
    const id = randomUUID();
    expect(idTacheEmailManuel(id, 3)).toBe(idJobEmailManuel(id, 3));
  });
});
