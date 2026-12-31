/**
 * SUITE D'ACCUEIL (lot 11-C2), contre un VRAI Postgres et un VRAI Redis : vraie file, vrai journal
 * des e-mails, vraie opposition. Aucun worker n'est démarré : rien ne part.
 *
 *     DATABASE_URL=postgresql://…/axion_test REDIS_URL=redis://localhost:6379 \
 *       pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/suite-accueil-postgres.spec.ts
 *
 * Sème ses propres lignes (adresses en `.test`) et les supprime. Sans base jetable, il se SAUTE.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { baseJetable } from "./outillage-chaine-emails";

const redis = process.env["REDIS_URL"] ?? "";
const jouable = baseJetable && /\/\/(localhost|127\.0\.0\.1)[:/]/.test(redis);

const JOUR = 86_400_000;

describe.skipIf(!jouable)("suite d'accueil sur Postgres et Redis réels", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let etape: typeof import("@/features/apporteurs-reseau/etapes-accueil/accueil");
  let passage: typeof import("@/features/apporteurs-reseau/passage-quotidien");
  let file: NonNullable<typeof import("@/server/queue/queues").emailsQueue>;
  let pii: typeof import("@/lib/pii-crypto");
  let empreinte: typeof import("@/lib/security/email-hash").hashEmailForLookup;
  const ids: string[] = [];
  const adresses: string[] = [];

  // L'allumage a lieu à A ; J+7 après une contresignature d'A + 1 jour tombe à A + 8 jours.
  const A = new Date("2027-03-01T07:00:00Z");
  const le = (jours: number) => new Date(A.getTime() + jours * JOUR);

  async function apporteur(o: { signe: Date; data?: Record<string, unknown> }) {
    const id = randomUUID();
    const adresse = `${id}@apporteur.test`;
    ids.push(id);
    adresses.push(adresse);
    await prisma.apporteurReseau.create({
      data: {
        id,
        statut: "signe",
        prenom: pii.encryptPii("Dominique"),
        nom: pii.encryptPii("Démo"),
        email: pii.encryptPii(adresse),
        emailHash: empreinte(adresse)!,
        signeParSocieteAt: o.signe,
        ...o.data,
      },
    });
    return { id, adresse };
  }

  const journal = (id: string) =>
    prisma.emailLog.findMany({ where: { template: "apporteur-accueil", entityId: id } });
  const enFile = async () =>
    (await file.getJobs(["waiting", "delayed", "prioritized", "paused"])).filter(
      (j) => j.name === "apporteur-accueil",
    );
  /** Le passage allumé, jour par jour, de `de` à `a` jours après l'allumage. */
  async function passer(de: number, a: number) {
    for (let j = de; j <= a; j += 1) await etape.etapeSuiteAccueil(le(j));
  }

  beforeAll(async () => {
    process.env["PII_ENCRYPTION_KEY"] = "ab".repeat(32);
    process.env["AUTH_SECRET"] = "secret-d-essai-".repeat(4);
    ({ prisma } = await import("@/lib/prisma"));
    pii = await import("@/lib/pii-crypto");
    ({ hashEmailForLookup: empreinte } = await import("@/lib/security/email-hash"));
    etape = await import("@/features/apporteurs-reseau/etapes-accueil/accueil");
    passage = await import("@/features/apporteurs-reseau/passage-quotidien");
    const q = (await import("@/server/queue/queues")).emailsQueue;
    if (!q) throw new Error("file absente");
    file = q;
    await file.obliterate({ force: true });
    await prisma.setting.deleteMany({
      where: { key: { startsWith: "apporteurs.suite_accueil." } },
    });
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (!prisma) return;
    await prisma.setting.deleteMany({
      where: { key: { startsWith: "apporteurs.suite_accueil." } },
    });
    await prisma.emailLog.deleteMany({ where: { recipient: { in: adresses } } });
    await prisma.apporteurResiliation.deleteMany({ where: { apporteurId: { in: ids } } });
    await prisma.apporteurReseauRetrait.deleteMany({ where: { apporteurId: { in: ids } } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: ids } } });
    await file?.obliterate({ force: true });
    await prisma.$disconnect();
  });

  it("ÉTEINT (réglage absent) : le passage quotidien n'envoie rien et n'écrit rien", async () => {
    vi.stubEnv("APPORTEUR_SUITE_ACCUEIL_ENABLED", "");
    const a = await apporteur({ signe: le(1) });
    await passage.passerReseauApporteurs(le(8));
    expect(await journal(a.id)).toEqual([]);
    expect(await enFile()).toEqual([]);
    expect(
      await prisma.setting.count({ where: { key: { startsWith: "apporteurs.suite_accueil." } } }),
    ).toBe(0);
    await prisma.apporteurReseau.delete({ where: { id: a.id } });
  });

  it("ALLUMÉ : un seul e-mail à J+7, jamais deux, rien pour un contrat signé avant", async () => {
    const ancien = await apporteur({ signe: le(-2) });
    await passer(0, 0); // premier passage allumé : la période commence à A
    const neuf = await apporteur({
      signe: le(1),
      data: { signatureApporteur: { version: "2.11" } },
    });
    await passer(1, 7);
    expect(await journal(neuf.id)).toEqual([]); // six jours : pas encore
    await passer(8, 20);
    await etape.etapeSuiteAccueil(le(20));
    expect(await journal(neuf.id)).toHaveLength(1);
    expect(await journal(ancien.id)).toEqual([]);
    const jobs = (await enFile()).filter((j) => j.data.to === neuf.adresse);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.data.payload).toMatchObject({
      contactName: "Dominique",
      dateContreSignature: "2 mars 2027",
      departSixMois: "reservation",
    });
    // Journal purgé et file vidée : la marque suffit, rien ne repart.
    await prisma.emailLog.deleteMany({ where: { entityId: neuf.id } });
    await file.obliterate({ force: true });
    await etape.etapeSuiteAccueil(le(20));
    expect(await enFile()).toEqual([]);
  });

  it("deux passages en même temps : un seul e-mail", async () => {
    await passer(21, 21);
    const a = await apporteur({ signe: le(21) });
    for (let j = 22; j <= 27; j += 1) await etape.etapeSuiteAccueil(le(j));
    await Promise.allSettled([etape.etapeSuiteAccueil(le(28)), etape.etapeSuiteAccueil(le(28))]);
    expect(await journal(a.id)).toHaveLength(1);
  });

  it("rien à une personne opposée, résiliée, retirée, refusée, effacée ou en préavis", async () => {
    await file.obliterate({ force: true });
    await passer(29, 30);
    const signe = le(30);
    const opposee = await apporteur({ signe });
    const resiliee = await apporteur({ signe, data: { statut: "resilie", resilieAt: le(31) } });
    const retiree = await apporteur({ signe });
    const refusee = await apporteur({ signe, data: { refuseAt: le(31) } });
    const effacee = await apporteur({ signe, data: { effaceLe: le(31) } });
    const preavis = await apporteur({ signe });
    const temoin = await apporteur({ signe });
    const { enregistrerOppositionPourAdresse } = await import("@/server/email/opposition");
    await enregistrerOppositionPourAdresse(opposee.adresse, { origine: "lien-email" });
    await prisma.apporteurReseauRetrait.create({ data: { apporteurId: retiree.id } });
    await prisma.apporteurResiliation.create({
      data: {
        apporteurId: preavis.id,
        initiative: "apporteur",
        fondement: "11.1",
        notifieeLe: le(31),
        effetLe: le(61),
        parId: "essai",
      },
    });
    await passer(31, 46);
    expect(await journal(temoin.id)).toHaveLength(1);
    for (const p of [opposee, resiliee, retiree, refusee, effacee, preavis]) {
      expect(await journal(p.id)).toEqual([]);
    }
    expect((await enFile()).map((j) => j.data.to)).toEqual([temoin.adresse]);
  });

  it("déjà un e-mail dans les 24 heures : reporté au lendemain", async () => {
    await passer(47, 48);
    const a = await apporteur({ signe: le(48) });
    await passer(49, 54);
    await prisma.emailLog.create({
      data: {
        template: "apporteur-releve",
        recipient: a.adresse,
        status: "sent",
        createdAt: new Date(le(55).getTime() - 3_600_000),
      },
    });
    await etape.etapeSuiteAccueil(le(55));
    expect(await journal(a.id)).toEqual([]);
    await etape.etapeSuiteAccueil(le(56));
    expect(await journal(a.id)).toHaveLength(1);
  });

  it("éteint puis rallumé après un trou : ce qui a été signé entre-temps n'est pas rattrapé", async () => {
    await passer(57, 57);
    const entreDeux = await apporteur({ signe: le(60) });
    await passer(70, 74);
    expect(await journal(entreDeux.id)).toEqual([]);
  });

  it("file indisponible : rien n'est perdu, le lendemain réessaie, une seule fois", async () => {
    await passer(75, 76);
    const a = await apporteur({ signe: le(76) });
    await passer(77, 82);
    const panne = vi.spyOn(file, "add").mockRejectedValue(new Error("Redis en panne"));
    await etape.etapeSuiteAccueil(le(83));
    expect(panne).toHaveBeenCalled();
    panne.mockRestore();
    await prisma.emailLog.deleteMany({ where: { entityId: a.id } });
    await passer(84, 86);
    expect(await journal(a.id)).toHaveLength(1);
    expect((await enFile()).filter((j) => j.data.to === a.adresse)).toHaveLength(1);
  });

  it("lien de dossier déjà parti : reconnu seulement s'il est accepté, récent et sans rebond", async () => {
    const { lienDossierDejaParti } =
      await import("@/features/apporteurs-reseau/etapes-accueil/lien-deja-parti");
    const a = await apporteur({ signe: le(88) });
    expect(await lienDossierDejaParti(a.id, le(98))).toBe(false);
    const ligne = await prisma.emailLog.create({
      data: {
        template: "apporteur-dossier-lien",
        recipient: a.adresse,
        status: "sent",
        sentAt: le(97),
        entityType: "ApporteurReseau",
        entityId: a.id,
      },
    });
    expect(await lienDossierDejaParti(a.id, le(98))).toBe(true);
    expect(await lienDossierDejaParti(a.id, le(138))).toBe(false); // trop ancien
    await prisma.emailLog.update({ where: { id: ligne.id }, data: { bounceType: "hard" } });
    expect(await lienDossierDejaParti(a.id, le(98))).toBe(false);
  });
});
