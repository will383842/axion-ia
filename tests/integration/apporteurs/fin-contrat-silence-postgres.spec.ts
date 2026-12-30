/**
 * Confirmation par le silence tombée juste avant la fin du contrat, contre un VRAI Postgres et par le vrai passage
 * quotidien, qui termine les contrats AVANT de confirmer par le silence (contrats antérieurs à la 2.8, art. 3.2).
 *
 *     DATABASE_URL=postgresql://…/axion_test pnpm test:integration tests/integration/apporteurs/fin-contrat-silence-postgres.spec.ts
 *
 * Aucun e-mail (`envoyer` et les alertes sont remplacés). Sans base jetable, le test se SAUTE.
 */
// @vitest-environment node

import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/envois", async (orig) => ({
  ...(await orig<object>()),
  envoyer: vi.fn(async () => "envoye"),
}));
const alertes = vi.hoisted(() => [] as Array<{ code: string; cibleId: string }>);
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: vi.fn(async (a: { code: string; cibleId: string }) => {
    alertes.push(a);
    return true;
  }),
}));
vi.mock("@/lib/equipe/revalider-distant", () => ({
  revaliderCheminsDepuisLeWorker: vi.fn(async () => undefined),
  revaliderFicheDepuisLeWorker: vi.fn(async () => undefined),
}));
vi.mock("@/server/queue/queues", async (orig) => ({
  ...(await orig<object>()),
  enqueueEmail: vi.fn(async () => ({ enqueued: false })),
}));

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url || process.env["NODE_ENV"] === "production") return false;
  try {
    const u = new URL(url);
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(u.pathname) || u.pathname === "/axion_ia_ci")
    );
  } catch {
    return false;
  }
})();

const HEURE = 3_600_000;
const JOUR = 24 * HEURE;
/** 1er février 2027, 00 h à Paris : le dernier jour du contrat est le 31 janvier. */
const EFFET = new Date("2027-01-31T23:00:00Z");
const autour = (ms: number) => new Date(EFFET.getTime() + ms);
/** Les passages quotidiens de 7 h : le dernier jour du contrat, puis le jour de l'effet. */
const DERNIER_JOUR = autour(-17 * HEURE);
const JOUR_DE_L_EFFET = autour(7 * HEURE);

describe.skipIf(!jetable)("silence et fin de contrat, sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let passage: typeof import("@/features/apporteurs-reseau/passage-quotidien");
  let resiliation: typeof import("@/features/apporteurs-reseau/resiliation");
  let presentationsMod: typeof import("@/features/apporteurs-reseau/presentations");
  let regles: typeof import("@/features/apporteurs-reseau/regles");
  let pii: typeof import("@/lib/pii-crypto");
  const apporteurs: string[] = [];
  const presentations: string[] = [];
  let numero = 602000000;

  beforeAll(async () => {
    vi.stubEnv("APPORTEURS_VALIDATION_RDV", "true");
    vi.stubEnv("APPORTEURS_RESERVATION_SUFFIT", "true");
    ({ prisma } = await import("@/lib/prisma"));
    passage = await import("@/features/apporteurs-reseau/passage-quotidien");
    resiliation = await import("@/features/apporteurs-reseau/resiliation");
    presentationsMod = await import("@/features/apporteurs-reseau/presentations");
    regles = await import("@/features/apporteurs-reseau/regles");
    pii = await import("@/lib/pii-crypto");
  });

  afterEach(async () => {
    alertes.length = 0;
    const presentationId = { in: presentations.splice(0) };
    const apporteurId = { in: apporteurs.splice(0) };
    await prisma.emailLog.deleteMany({ where: { entityId: presentationId } });
    await prisma.propositionRendezVousPresentation.deleteMany({ where: { presentationId } });
    await prisma.presentationReservation.deleteMany({ where: { presentationId } });
    await prisma.presentationEntreprise.deleteMany({ where: { id: presentationId } });
    await prisma.apporteurAvenant.deleteMany({ where: { apporteurId } });
    await prisma.apporteurResiliation.deleteMany({ where: { apporteurId } });
    await prisma.apporteurReseau.deleteMany({ where: { id: apporteurId } });
  });

  afterAll(async () => {
    if (prisma) await prisma.$disconnect();
    vi.unstubAllEnvs();
  });

  async function apporteur(o: { version?: string; fin?: boolean; avenantLe?: Date } = {}) {
    const a = await prisma.apporteurReseau.create({
      data: {
        prenom: pii.encryptPii("Test")!,
        nom: pii.encryptPii("Essai")!,
        email: pii.encryptPii(`${randomUUID()}@reseau.example`)!,
        emailHash: randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, ""),
        statut: "signe",
        signeParSocieteAt: autour(-200 * JOUR),
        signatureApporteur: { version: o.version ?? "2.6", nom: "Test Essai" },
      },
      select: { id: true },
    });
    apporteurs.push(a.id);
    if (o.avenantLe)
      await prisma.apporteurAvenant.create({
        data: {
          apporteurId: a.id,
          numero: 1,
          versionCible: "2.8",
          versionDepart: "2.6",
          texteAvenant: "essai",
          texteAvenantSha256: "a".repeat(64),
          texteContratSha256: await contratAvecClause(),
          statut: "enregistre",
          enregistreAt: o.avenantLe,
        },
      });
    if (o.fin !== false)
      await prisma.apporteurResiliation.create({
        data: {
          apporteurId: a.id,
          initiative: "apporteur",
          fondement: "11.1",
          notifieeLe: autour(-31 * JOUR),
          effetLe: EFFET,
          parId: "essai",
        },
      });
    return a.id;
  }

  /** L'empreinte d'un contrat 2.8 qui porte la clause transitoire (art. 13.5). */
  async function contratAvecClause(): Promise<string> {
    const m = await import("@/features/apporteurs-reseau/avenant/console-texte");
    return m.EMPREINTES_CONTRAT_2_8_AVEC_CLAUSE_TRANSITOIRE[0]!;
  }

  /** Une entreprise dont le silence tombe exactement à `silence` (contactée 5 jours après la saisie, ou jamais). */
  async function entreprise(
    apporteurId: string,
    silence: Date,
    o: { siren?: string; jamaisContactee?: boolean } = {},
  ) {
    const p = await prisma.presentationEntreprise.create({
      data: {
        apporteurId,
        siren: o.siren ?? String(++numero),
        statut: "reservee",
        denomination: "Entreprise fictive",
        personneNom: pii.encryptPii("Personne")!,
        personneEmail: pii.encryptPii("p@example.test")!,
        recueAt: new Date(silence.getTime() - (o.jamaisContactee ? 60 : 35) * JOUR),
        contactEnvoyeAt: o.jamaisContactee ? null : new Date(silence.getTime() - 30 * JOUR),
      },
      select: { id: true },
    });
    presentations.push(p.id);
    return p.id;
  }

  const lire = (id: string) =>
    prisma.presentationEntreprise.findUniqueOrThrow({
      where: { id },
      select: { statut: true, confirmeeAt: true, confirmationTacite: true, protegeeJusquAt: true },
    });
  const garde = (silence: Date) => ({
    statut: "terminee",
    confirmeeAt: silence,
    confirmationTacite: true,
    protegeeJusquAt: EFFET,
  });
  const SANS_DROIT = {
    statut: "terminee",
    confirmeeAt: null,
    confirmationTacite: false,
    protegeeJusquAt: null,
  };
  const signalees = () => alertes.filter((x) => x.code === "apporteur_rdv_fin_contrat");

  /** Le présentateur à qui revient une commande signée à cette date, par les lectures du paiement. */
  async function attributaire(siren: string, signeeAt: Date): Promise<string | null> {
    const candidates = (await passage.lirePresentationsProtegees()).filter(
      (p) => p.siren === siren,
    );
    const r = passage.presentationPourEtablissement(candidates, new Map(), signeeAt, null);
    return r && "presentation" in r ? r.presentation.id : null;
  }

  it.each([
    ["la veille de l'effet, après le passage du jour", -12 * HEURE],
    ["à l'instant exact de la fin", 0],
  ])("silence tombé %s : le droit reste, coupé à la fin", async (_quand, ecart) => {
    const silence = autour(ecart);
    const a = await apporteur();
    const p = await entreprise(a, silence, { siren: "602900001" });
    await passage.passerReseauApporteurs(DERNIER_JOUR);
    expect(await lire(p)).toMatchObject({ statut: "reservee" });

    await passage.passerReseauApporteurs(JOUR_DE_L_EFFET);
    expect(await lire(p)).toEqual(garde(silence));
    expect(signalees()).toEqual([]);
    // Art. 12.3 : la commande signée avant la fin lui revient ; celle d'après, non.
    expect(await attributaire("602900001", autour(-HEURE))).toBe(p);
    expect(await attributaire("602900001", autour(HEURE))).toBeNull();
  });

  it("entreprise jamais contactée : soixante jours après la saisie, même droit", async () => {
    const silence = autour(-2 * HEURE);
    const p = await entreprise(await apporteur(), silence, { jamaisContactee: true });
    await passage.passerReseauApporteurs(JOUR_DE_L_EFFET);
    expect(await lire(p)).toEqual(garde(silence));
  });

  it.each([1, 3 * HEURE, JOUR])(
    "silence tombé %s ms après la fin : aucun droit, même si le passage vient plus tard",
    async (ecart) => {
      const p = await entreprise(await apporteur(), autour(ecart));
      await passage.passerReseauApporteurs(autour(2 * JOUR));
      expect(await lire(p)).toEqual(SANS_DROIT);
      expect(signalees()).toEqual([]);
    },
  );

  it("six mois déjà écoulés à la fin : le terme d'origine n'est pas repoussé", async () => {
    const silence = autour(-160 * JOUR);
    const p = await entreprise(await apporteur(), silence);
    await passage.passerReseauApporteurs(JOUR_DE_L_EFFET);
    expect(await lire(p)).toEqual({
      ...garde(silence),
      protegeeJusquAt: regles.finDeProtection(new Date(silence.getTime() - 35 * JOUR)),
    });
    expect(signalees()).toEqual([]);
  });

  it("démentie avant la fin, ou au même instant : jamais de droit", async () => {
    const a = await apporteur();
    const avant = await entreprise(a, autour(-12 * HEURE));
    const pendant = await entreprise(a, autour(-12 * HEURE));
    const temoin = await entreprise(a, autour(-12 * HEURE));
    expect(await presentationsMod.dementirPresentation(avant)).toEqual({ ok: true });

    // Le démenti de `pendant` passe après les lectures de la fin de contrat, juste avant son écriture.
    const origine = prisma.$transaction.bind(prisma);
    const espion = vi.spyOn(prisma, "$transaction").mockImplementationOnce((async (
      ...args: Parameters<typeof origine>
    ) => {
      await prisma.presentationEntreprise.update({
        where: { id: pendant },
        data: { statut: "dementie" },
      });
      return origine(...args);
    }) as never);
    try {
      expect(await resiliation.executerResiliation(a, EFFET, JOUR_DE_L_EFFET)).toMatchObject({
        ok: true,
      });
    } finally {
      espion.mockRestore();
    }
    const dementie = { ...SANS_DROIT, statut: "dementie" };
    expect(await lire(avant)).toEqual(dementie);
    expect(await lire(pendant)).toEqual(dementie);
    expect(await lire(temoin)).toEqual(garde(autour(-12 * HEURE)));
  });

  it("déjà attribuée : la réponse de l'entreprise garde sa date ; l'attribution d'un autre apporteur ne bouge pas", async () => {
    const siren = "602900002";
    const a = await apporteur();
    const b = await apporteur({ fin: false });
    const repondue = await entreprise(a, autour(-12 * HEURE));
    const reponseLe = autour(-10 * JOUR);
    expect(await presentationsMod.confirmerPresentation(repondue, reponseLe, DERNIER_JOUR)).toEqual(
      {
        ok: true,
      },
    );
    // L'autre apporteur a déclaré la même entreprise AVANT, et elle lui est attribuée.
    const autre = await entreprise(b, autour(-40 * JOUR), { siren });
    await prisma.presentationEntreprise.update({
      where: { id: autre },
      data: {
        statut: "confirmee",
        confirmeeAt: autour(-40 * JOUR),
        protegeeJusquAt: autour(90 * JOUR),
      },
    });
    const seconde = await entreprise(a, autour(-12 * HEURE), { siren });
    const autreAvant = await lire(autre);

    await passage.passerReseauApporteurs(JOUR_DE_L_EFFET);
    expect(await lire(repondue)).toEqual({
      statut: "terminee",
      confirmeeAt: reponseLe,
      confirmationTacite: false,
      protegeeJusquAt: EFFET,
    });
    expect(await lire(autre)).toEqual(autreAvant);
    // La seconde garde ce que le silence lui donnait, mais la commande revient à la première déclaration.
    expect(await lire(seconde)).toEqual(garde(autour(-12 * HEURE)));
    expect(await attributaire(siren, autour(-HEURE))).toBe(autre);
  });

  it("double passage, au même instant puis le lendemain : une seule écriture, mêmes dates", async () => {
    const silence = autour(-12 * HEURE);
    const a = await apporteur();
    const p = await entreprise(a, silence);
    await Promise.all([
      resiliation.executerResiliationsEchues(JOUR_DE_L_EFFET),
      resiliation.executerResiliationsEchues(JOUR_DE_L_EFFET),
    ]);
    expect(await lire(p)).toEqual(garde(silence));
    await passage.passerReseauApporteurs(autour(31 * HEURE));
    expect(await lire(p)).toEqual(garde(silence));
    expect(
      await prisma.activityLog.count({
        where: { targetId: a, action: "apporteur.resiliation_effective" },
      }),
    ).toBe(1);
  });

  it("prise de contact revenue en erreur : le silence n'a pas couru, aucun droit", async () => {
    const p = await entreprise(await apporteur(), autour(-12 * HEURE));
    await prisma.emailLog.create({
      data: {
        jobId: `essai-${randomUUID()}`,
        template: "entreprise-prise-de-contact-apporteur",
        recipient: "p@example.test",
        status: "bounced",
        bounceType: "hard",
        entityType: "PresentationEntreprise",
        entityId: p,
      },
    });
    await passage.passerReseauApporteurs(JOUR_DE_L_EFFET);
    expect(await lire(p)).toEqual(SANS_DROIT);
    expect(signalees()).toEqual([]);
  });

  it("contrats plus récents : rien ne change", async () => {
    // Signé en 2.8 : avec ou sans ligne de réservation, le silence ne donne rien.
    const a = await apporteur({ version: "2.8" });
    const sansLigne = await entreprise(a, autour(-12 * HEURE));
    const avecLigne = await entreprise(a, autour(-12 * HEURE));
    // Ancien contrat, mais une ligne de réservation fait foi.
    const b = await apporteur();
    const ancienneAvecLigne = await entreprise(b, autour(-12 * HEURE));
    for (const presentationId of [avecLigne, ancienneAvecLigne])
      await prisma.presentationReservation.create({
        data: { presentationId, regle: "rendez_vous", reserveeJusquAt: autour(20 * JOUR) },
      });
    // Avenant 2.8 en vigueur : une entreprise déclarée ensuite suit la règle du rendez-vous.
    const c = await apporteur({ avenantLe: autour(-50 * JOUR) });
    const declareeApres = await entreprise(c, autour(-12 * HEURE));
    // Avenant 2.8 du dernier jour : l'attente bascule (art. 13.5), sauf si le silence l'avait déjà confirmée.
    const d = await apporteur({ avenantLe: autour(-10 * HEURE) });
    const basculee = await entreprise(d, autour(-5 * HEURE));
    const dejaAcquise = await entreprise(d, autour(-30 * HEURE));

    await passage.passerReseauApporteurs(JOUR_DE_L_EFFET);
    for (const id of [sansLigne, avecLigne, ancienneAvecLigne, declareeApres, basculee])
      expect(await lire(id)).toEqual(SANS_DROIT);
    expect(await lire(dejaAcquise)).toEqual(garde(autour(-30 * HEURE)));
    expect(
      (
        await prisma.presentationReservation.findMany({
          where: { presentationId: { in: [avecLigne, ancienneAvecLigne] } },
          select: { reserveeJusquAt: true },
        })
      ).map((r) => r.reserveeJusquAt),
    ).toEqual([EFFET, EFFET]);
    expect(signalees()).toEqual([]);
  });
});
