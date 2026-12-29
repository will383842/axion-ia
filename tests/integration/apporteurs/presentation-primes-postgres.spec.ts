/**
 * Primes de présentation (lot 5-F3) contre un vrai Postgres, à deux apporteurs : scénarios R45, R45 bis
 * et R57, gestes simultanés, réglage éteint. Montants et personnes INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/presentation-primes-postgres.spec.ts
 *
 * Présentations, primes, factures, devis, dossiers de garantie et commissions sont réels ; le registre
 * public, le contrat qui prévoit les primes, la session, les e-mails et l'indicateur du jalon sont
 * simulés. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  /** Verrou du plafond : la seule personne présentée que CE passage traite. */
  seule: { lire: (): string | undefined => undefined },
  alertes: [] as string[],
  nonCouverts: new Set<string>(),
  indicateur: null as null | { etat: "vert" | "rouge" | "pas_assez_de_recul"; motif: string },
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: "super_admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/avoir-client", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/avoir-client")>()),
  prevenirAjustement: vi.fn(),
  prevenirRetenue: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async (a: { code: string }) => {
    h.alertes.push(a.code);
    return true;
  },
}));
vi.mock("@/features/apporteurs-reseau/annuaire", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/annuaire")>()),
  lireRegistre: async () => ({ ok: true, entreprise: { active: true } }),
  lireEntrepriseParSiren: async () => ({ ok: true, entreprise: { active: true } }),
}));
vi.mock("@/features/apporteurs-reseau/primes-contrat-en-vigueur", () => ({
  voiesDesPrimes: async (a: Array<{ id: string }>) =>
    new Map(a.filter((x) => !h.nonCouverts.has(x.id)).map((x) => [x.id, "autofacture"])),
  apporteursCouvertsParLesPrimes: async (l: Array<{ id: string }>) => new Set(l.map((a) => a.id)),
}));
vi.mock("@/features/apporteurs-reseau/dossiers-essai-lecture", async (original) => {
  const m = await original<typeof import("@/features/apporteurs-reseau/dossiers-essai-lecture")>();
  return {
    ...m,
    idsDossiersEssai: async (ids: string[]) => {
      const seule = h.seule.lire();
      return seule !== undefined && ids[0] !== seule ? new Set(ids) : m.idsDossiersEssai(ids);
    },
  };
});
vi.mock("@/features/apporteurs-reseau/challenge-cooptation", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/challenge-cooptation")>()),
  lireIndicateurDuJalon: async () => h.indicateur,
}));

const url = process.env["DATABASE_URL"];
const jetable = (() => {
  if (!url) return false;
  try {
    const u = new URL(url);
    const base = decodeURIComponent(u.pathname.replace(/^\//, ""));
    return (
      ["localhost", "127.0.0.1", "postgres"].includes(u.hostname) &&
      (/test/i.test(base) || base === "axion_ia_ci") &&
      process.env["NODE_ENV"] !== "production"
    );
  } catch {
    return false;
  }
})();

const PRIME = 5_500;
const COMMISSION = 30_000;
const PENDANT = new Date("2020-03-15T08:00:00Z");

describe.skipIf(!jetable)("primes de présentation sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let actions: typeof import("@/features/apporteurs-reseau/actions-primes-console");
  let cooptation: typeof import("@/features/apporteurs-reseau/challenge-cooptation");
  const apporteurs: string[] = [];
  const clients: string[] = [];
  const challenges: string[] = [];
  let clientId = "";
  let challengeId = "";
  let parrain = "";
  let presente = "";
  let rang = 0;

  const nouvelApporteur = async (data: Record<string, unknown> = {}) => {
    const id = randomUUID();
    apporteurs.push(id);
    rang += 1;
    await prisma.apporteurReseau.create({
      data: {
        id,
        prenom: "Alex",
        nom: "Essai",
        email: `${id}@exemple.invalid`,
        emailHash: id,
        statut: "signe",
        siren: String(200_000_000 + rang),
        signeParSocieteAt: new Date("2019-09-01T10:00:00Z"),
        signatureApporteur: { version: "2.13" },
        ...data,
      },
    });
    return id;
  };

  const presenter = async (presentateurId: string, presenteId: string) =>
    prisma.presentationContact.create({
      data: { presentateurId, presenteId, source: "lien", presenteLe: new Date("2019-06-01") },
    });

  const nouveauChallenge = async (data: Record<string, unknown> = {}) => {
    const id = randomUUID();
    challenges.push(id);
    await prisma.challengeApporteur.create({
      data: {
        id,
        titre: "Présentation d'essai",
        debutLe: new Date("2019-07-01"),
        finLe: new Date("2020-12-31"),
        paiementJusquAu: new Date("2021-03-31"),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        niveau: "cooptation",
        seuil: 2,
        primeHtCents: PRIME,
        reglement: "Règlement d'essai.",
        statut: "publie",
        publieAt: new Date("2019-07-01"),
        ...data,
      },
    });
    return id;
  };

  interface Options {
    commandee?: string;
    rapport?: string | null;
    client?: string;
    demande?: boolean;
    payee?: Date;
    emise?: string;
    /** Une seule commande de plusieurs Journées : un rapport par Journée. */
    rapports?: Array<string | null>;
  }

  /** Une Journée commandée, facturée, payée, avec sa commission et son dossier de garantie. */
  const journee = async (apporteurId: string, o: Options = {}) => {
    const client = o.client ?? clientId;
    const rapports = o.rapports ?? [o.rapport === undefined ? "2020-01-22" : o.rapport];
    const nb = rapports.length;
    const suffixe = randomUUID().slice(0, 18);
    const lignes = [
      {
        offreCode: "journee-ia",
        designation: "Journée IA",
        quantite: nb,
        prixUnitaireHtCents: 100_000,
      },
    ];
    const devis = await prisma.devis.create({
      data: {
        numero: `ESSAI-D-${suffixe}`,
        clientId: client,
        lignes,
        montantTotalHtCents: 100_000 * nb,
        mentionTva: "TVA 20 %",
        dateValidite: new Date("2020-12-01"),
        journeeIa: true,
        acceptedAt: new Date(o.commandee ?? "2020-01-10T10:00:00Z"),
      },
    });
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `ESSAI-F-${suffixe}`,
        clientId: client,
        devisId: devis.id,
        lignes,
        montantHtCents: 100_000 * nb,
        statut: "payee",
        emiseAt: new Date(o.emise ?? "2020-01-15T10:00:00Z"),
        paidAt: o.payee ?? new Date("2020-01-20T10:00:00Z"),
        activite: "audit",
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
        montantTvaCents: 20_000 * nb,
        montantTtcCents: 120_000 * nb,
        tvaExoneree: false,
        regimeTva: "assujetti",
      },
    });
    // Une facture « payée » a son encaissement : sans lui, la prime attend comme la commission.
    await prisma.payment.create({
      data: {
        factureFormationId: facture.id,
        provider: "manual_check",
        type: "balance",
        status: "succeeded",
        amountCents: 120_000 * nb,
        paidAt: o.payee ?? new Date("2020-01-20T10:00:00Z"),
      },
    });
    await prisma.garantieJourneeIa.createMany({
      data: rapports.map((rapport, n) => ({
        clientId: client,
        devisId: devis.id,
        prixHtCents: 100_000,
        seuilHtCents: 100_000,
        dateJournee: new Date(Date.UTC(2020, 0, 15 + n)),
        ...(rapport ? { rapportRemisLe: new Date(rapport) } : {}),
        ...(o.demande ? { demandeRecueLe: new Date("2020-02-01") } : {}),
      })),
    });
    const c = await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: facture.id,
        activite: "formation",
        factureHtCents: 100_000 * nb,
        montantCents: COMMISSION,
        statut: "due",
      },
    });
    return c.id;
  };

  const nouveauClient = async (siren?: string) => {
    const id = randomUUID();
    clients.push(id);
    await prisma.client.create({
      data: {
        id,
        numero: `ESSAI-C-${id.slice(0, 18)}`,
        raisonSociale: "Client d'essai",
        ...(siren ? { siren } : {}),
      },
    });
    return id;
  };

  const constater = (quand = PENDANT) => cooptation.constaterPresentations(quand, { challengeId });
  const primes = () =>
    prisma.challengePrime.findMany({ where: { challengeId }, orderBy: { creeAt: "asc" } });
  const primeDe = (apporteurId: string, presenteId = presente) =>
    prisma.challengePrime.findFirstOrThrow({ where: { challengeId, apporteurId, presenteId } });
  const valider = async (apporteurId = parrain) =>
    actions.validerPrime((await primeDe(apporteurId)).id, true);
  const sommes = (apporteurId: string) =>
    prisma.commissionApporteur.findMany({
      where: { apporteurId, activite: "prime_challenge" },
    });
  const deux = async (apporteurId = presente, o: Options = {}) => [
    await journee(apporteurId, o),
    await journee(apporteurId, o),
  ];

  beforeAll(async () => {
    for (const n of ["CONSOLE", "PRIMES", "COOPTATION"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    ({ prisma } = await import("@/lib/prisma"));
    actions = await import("@/features/apporteurs-reseau/actions-primes-console");
    cooptation = await import("@/features/apporteurs-reseau/challenge-cooptation");
  });

  const menage = async () => {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      await tx.challengePrime.deleteMany({ where: { challengeId: { in: challenges } } });
      await tx.challengeApporteur.deleteMany({ where: { id: { in: challenges } } });
    });
    await prisma.presentationContact.deleteMany({
      where: { presenteId: { in: apporteurs } },
    });
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.garantieJourneeIa.deleteMany({ where: { clientId: { in: clients } } });
    await prisma.payment.deleteMany({ where: { factureFormation: { clientId: { in: clients } } } });
    await prisma.factureFormation.deleteMany({ where: { clientId: { in: clients } } });
    await prisma.devis.deleteMany({ where: { clientId: { in: clients } } });
    await prisma.client.deleteMany({ where: { id: { in: clients } } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    apporteurs.length = 0;
    clients.length = 0;
    challenges.length = 0;
  };

  beforeEach(async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "true");
    await menage();
    h.alertes.length = 0;
    h.nonCouverts.clear();
    h.indicateur = { etat: "vert", motif: "essai" };
    clientId = await nouveauClient();
    challengeId = await nouveauChallenge();
    parrain = await nouvelApporteur();
    presente = await nouvelApporteur({ signeParSocieteAt: new Date("2019-12-01T10:00:00Z") });
    await presenter(parrain, presente);
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (!prisma) return;
    await menage();
    await prisma.$disconnect();
  });

  /** Les phrases du règlement que l'outil lit (montants inventés). */
  const COOP =
    "Les deux contrats doivent être en cours le jour où le client signe la commande de la deuxième Journée comptée. " +
    "Une Journée commandée par vous ou par votre propre entreprise ne compte pas. Une Journée compte seulement si son prix net facturé est d’au moins 1 000 € HT. " +
    "Une personne attend 30 jours après la remise du rapport de chacune des deux Journées.";
  const signe = (d: string) => ({ signeParSocieteAt: new Date(d) });
  const maj = (id: string, data: Record<string, unknown>) =>
    prisma.apporteurReseau.update({ where: { id }, data });
  const etat = async () =>
    (await primes())
      .map(
        (p) =>
          `${p.apporteurId === parrain ? "parrain" : p.apporteurId === presente ? "presente" : "autre"}:${p.statut}`,
      )
      .sort();
  const coop = async (data: Record<string, unknown> = {}) => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "100000");
    challengeId = await nouveauChallenge({
      reglement: COOP,
      prixNetMinimumCents: 100_000,
      paiementJusquAu: new Date("2021-07-31"),
      ...data,
    });
  };
  it("R45 : la 1re Journée ne crée rien, la 2e crée deux primes, chacune validable une fois", async () => {
    await journee(presente);
    expect(await constater()).toEqual({ creees: 0, interrompu: false });
    await journee(presente);
    expect(await constater()).toEqual({ creees: 2, interrompu: false });
    expect((await primes()).map((p) => [p.apporteurId, p.montantHtCents, p.nbJournees])).toEqual(
      expect.arrayContaining([
        [parrain, PRIME, 2],
        [presente, PRIME, 2],
      ]),
    );
    expect((await primeDe(parrain)).payableLe).toEqual(new Date("2020-02-21"));
    expect(await valider(parrain)).toEqual({ ok: true });
    expect(await valider(presente)).toEqual({ ok: true });
    expect((await sommes(parrain)).map((c) => c.montantCents)).toEqual([PRIME]);
    expect((await sommes(presente)).map((c) => c.montantCents)).toEqual([PRIME]);
    expect(await valider(parrain)).toMatchObject({ ok: false, code: "deja_decidee" });
  });

  it("montant corrigé puis correction retirée : le montant du règlement revient, avant et après validation", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    await deux();
    await constater();
    const { id } = await primeDe(parrain);
    const corriger = () => actions.corrigerMontantPrime(id, 1_000, "autre", "essai");
    expect(await corriger()).toMatchObject({ ok: true });
    expect(await actions.retirerCorrection(id, "essai")).toEqual({ ok: true });
    expect(await corriger()).toMatchObject({ ok: true });
    expect(await valider(parrain)).toEqual({ ok: true });
    expect((await sommes(parrain)).map((c) => c.montantCents)).toEqual([1_000]);
    expect(await actions.retirerCorrection(id, "essai")).toEqual({ ok: true });
    expect((await sommes(parrain)).map((c) => c.montantCents)).toEqual([PRIME]);
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
  });

  it("gestes simultanés : une seule prime de chaque côté, un seul versement", async () => {
    await deux();
    const autre = await nouveauChallenge();
    const tous = await Promise.all([
      constater(),
      constater(),
      cooptation.constaterPresentations(PENDANT, { challengeId: autre }),
      cooptation.constaterPresentations(PENDANT),
    ]);
    expect(tous.every((r) => !r.interrompu)).toBe(true);
    const toutes = await prisma.challengePrime.findMany({ where: { presenteId: presente } });
    expect(toutes).toHaveLength(2);
    const id = toutes.find((p) => p.apporteurId === parrain)!.id;
    const clics = await Promise.all([1, 2, 3].map(() => actions.validerPrime(id, true)));
    expect(clics.filter((r) => r.ok)).toHaveLength(1);
    expect(await sommes(parrain)).toHaveLength(1);
  });

  it("lien coupé, même coordonnée, dossier d'essai : aucune prime", async () => {
    await deux();
    await prisma.presentationContact.updateMany({
      where: { presenteId: presente },
      data: { coupeLe: new Date(), coupeMotif: "essai" },
    });
    expect((await constater()).creees).toBe(0);
    await prisma.presentationContact.updateMany({
      where: { presenteId: presente },
      data: { coupeLe: null, coupeMotif: null },
    });
    const { siren } = await prisma.apporteurReseau.findUniqueOrThrow({ where: { id: parrain } });
    await prisma.apporteurReseau.update({ where: { id: presente }, data: { siren } });
    expect((await constater()).creees).toBe(0);
    await prisma.apporteurReseau.update({
      where: { id: presente },
      data: { siren: "999999999", noteInterne: "ESSAI recette du jour" },
    });
    expect((await constater()).creees).toBe(0);
  });

  it("lien coupé APRÈS le constat : la validation est refusée", async () => {
    await deux();
    await constater();
    await prisma.presentationContact.updateMany({
      where: { presenteId: presente },
      data: { coupeLe: new Date(), coupeMotif: "essai" },
    });
    expect(await valider()).toMatchObject({ ok: false, code: "presentation_coupee" });
    expect(await sommes(parrain)).toHaveLength(0);
  });

  it("fenêtre de 6 mois : commande le jour de l'échéance oui, le lendemain non", async () => {
    // Contresignature le 01/12/2019 : le 01/06/2020 est le dernier jour.
    await journee(presente, { commandee: "2020-06-01T10:00:00Z" });
    const tard = await journee(presente, { commandee: "2020-06-02T10:00:00Z" });
    expect((await constater()).creees).toBe(0);
    await prisma.commissionApporteur.update({ where: { id: tard }, data: { statut: "annulee" } });
    await journee(presente, { commandee: "2020-06-01T10:00:00Z" });
    expect((await constater()).creees).toBe(2);
  });

  it("Journée chez l'entreprise de qui présente : elle ne compte pas", async () => {
    const { siren } = await prisma.apporteurReseau.findUniqueOrThrow({ where: { id: parrain } });
    const sien = await nouveauClient(siren!);
    await journee(presente);
    await journee(presente, { client: sien });
    expect((await constater()).creees).toBe(0);
  });

  it("remboursement : à valider → refusée ; validée → à reprendre, puis reprise", async () => {
    const [, seconde] = await deux();
    await constater();
    expect(await valider(parrain)).toEqual({ ok: true });
    await prisma.commissionApporteur.update({
      where: { id: seconde! },
      data: { statut: "annulee" },
    });
    await constater();
    expect(await primeDe(presente)).toMatchObject({ statut: "refusee" });
    expect(await primeDe(parrain)).toMatchObject({ statut: "a_reprendre" });
    expect((await sommes(parrain))[0]!.litigeDepuis).not.toBeNull();
    const { id } = await primeDe(parrain);
    expect(await actions.confirmerReprisePrime(id, "client remboursé")).toEqual({ ok: true });
    expect((await sommes(parrain)).map((c) => c.statut)).toEqual(["annulee"]);
    expect(await primeDe(parrain)).toMatchObject({ statut: "reprise", presenteId: presente });
  });

  it("R57 : deux présentés donnent deux primes ; plafond atteint, plus rien", async () => {
    const second = await nouvelApporteur({ signeParSocieteAt: new Date("2019-12-01T10:00:00Z") });
    await presenter(parrain, second);
    await deux();
    await deux(second);
    expect((await constater()).creees).toBe(4);
    expect(
      await prisma.challengePrime.count({ where: { challengeId, apporteurId: parrain } }),
    ).toBe(2);

    await prisma.challengeApporteur.update({
      where: { id: challengeId },
      data: { plafondBeneficiaires: 2 },
    });
    const troisieme = await nouvelApporteur({
      signeParSocieteAt: new Date("2019-12-01T10:00:00Z"),
    });
    await presenter(parrain, troisieme);
    await deux(troisieme);
    // Seule la personne présentée reçoit la sienne.
    expect((await constater()).creees).toBe(1);
    expect(h.alertes).toContain("challenge_plafond_presentes");
  });

  it("R57 : carence, rapport, demande de remboursement et litige bloquent la validation", async () => {
    const hier = new Date(Date.now() - 86_400_000);
    await journee(presente);
    const b = await journee(presente, { rapport: null });
    await constater();
    expect((await primeDe(parrain)).payableLe).not.toBeUndefined();
    expect(await valider()).toMatchObject({ ok: false, code: "rapport_non_date" });
    await prisma.commissionApporteur.update({ where: { id: b }, data: { statut: "annulee" } });
    const c = await journee(presente, { rapport: hier.toISOString().slice(0, 10) });
    expect(await valider()).toMatchObject({ ok: false, code: "attente_rapport" });
    await prisma.commissionApporteur.update({ where: { id: c }, data: { statut: "annulee" } });
    const d = await journee(presente, { demande: true });
    expect(await valider()).toMatchObject({ ok: false, code: "demande_en_cours" });
    await prisma.commissionApporteur.update({ where: { id: d }, data: { statut: "annulee" } });
    const e = await journee(presente);
    await prisma.commissionApporteur.update({
      where: { id: e },
      data: { litigeDepuis: new Date(), litigeMotif: "essai" },
    });
    expect(await valider()).toMatchObject({ ok: false, code: "litige" });
    await prisma.commissionApporteur.update({
      where: { id: e },
      data: { litigeDepuis: null, litigeMotif: null },
    });
    expect(await valider()).toEqual({ ok: true });
  });

  it("une commande de trois Journées : la troisième, sans rapport, ne retient pas les deux premières", async () => {
    await journee(presente, { rapports: ["2020-01-22", null, null] });
    await constater();
    expect(await valider()).toMatchObject({ ok: false, code: "rapport_non_date" });
    const seconde = await prisma.garantieJourneeIa.findFirstOrThrow({
      where: { clientId, rapportRemisLe: null },
      orderBy: { dateJournee: "asc" },
    });
    await prisma.garantieJourneeIa.update({
      where: { id: seconde.id },
      data: { rapportRemisLe: new Date("2020-02-03") },
    });
    const r = await Promise.all([valider(), valider()]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(await sommes(parrain)).toHaveLength(1);
  });

  it("R45 bis : rouge après le jalon, la validation passe avec une alerte et son motif", async () => {
    await deux();
    await constater();
    h.indicateur = { etat: "rouge", motif: "essai rouge" };
    expect(await valider()).toEqual({ ok: true });
    expect((await primeDe(parrain)).motif).toBe("[jalon] rouge : essai rouge");
    expect(h.alertes).toContain("challenge_presentation_jalon");
  });

  it("ni vert ni rouge, ou indicateur illisible : validation possible, motif écrit", async () => {
    await deux();
    await constater();
    h.indicateur = { etat: "pas_assez_de_recul", motif: "trop tôt" };
    expect(await valider()).toEqual({ ok: true });
    expect((await primeDe(parrain)).motif).toBe("[jalon] pas_assez_de_recul : trop tôt");
    h.indicateur = null;
    expect(await valider(presente)).toEqual({ ok: true });
    expect((await primeDe(presente)).motif).toContain("[jalon] illisible");
    expect(h.alertes).not.toContain("challenge_presentation_jalon");
  });

  it("R45 bis : avant le jalon, l'indicateur n'est pas regardé", async () => {
    // Tout est récent, sauf la carence de 30 jours : publié il y a 50 jours.
    const ilYA = (n: number) => new Date(Date.now() - n * 86_400_000);
    challengeId = await nouveauChallenge({
      debutLe: ilYA(50),
      publieAt: ilYA(50),
      finLe: new Date("2099-12-31"),
      paiementJusquAu: new Date("2099-12-31"),
    });
    await maj(presente, { signeParSocieteAt: ilYA(48) });
    await deux(presente, {
      commandee: ilYA(45).toISOString(),
      emise: ilYA(44).toISOString(),
      payee: ilYA(40),
      rapport: ilYA(40).toISOString().slice(0, 10),
    });
    await constater(new Date());
    h.indicateur = { etat: "rouge", motif: "essai" };
    expect(await valider()).toEqual({ ok: true });
  });

  it("réglage éteint : rien n'est constaté, et une prime de présentation ne se valide pas", async () => {
    await deux();
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "false");
    expect(await constater()).toEqual({ creees: 0, interrompu: false });
    expect(await primes()).toHaveLength(0);
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "true");
    await constater();
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "false");
    expect(await valider()).toMatchObject({ ok: false, code: "eteint" });
  });

  it("le bouton « Relancer le constat » crée les primes de présentation", async () => {
    await deux();
    // Fenêtre de création de 2020 close aujourd'hui : challenge encore ouvert.
    await prisma.challengeApporteur.update({
      where: { id: challengeId },
      data: { finLe: new Date("2099-12-31"), paiementJusquAu: new Date("2099-12-31") },
    });
    expect(await actions.relancerConstat(challengeId)).toEqual({ ok: true, creees: 2 });
  });
  it("témoin : règlement COOP, cas simple", async () => {
    await coop();
    await maj(presente, signe("2020-01-05T10:00:00Z"));
    await deux();
    expect(await constater()).toEqual({ creees: 2, interrompu: false });
    expect(await valider()).toEqual({ ok: true });
    expect(await valider(presente)).toEqual({ ok: true });
  });
  it("facture après le dernier jour, dans les 6 mois de la signature : due", async () => {
    await coop();
    await maj(presente, signe("2020-12-01T10:00:00Z"));
    await deux(presente, {
      commandee: "2021-03-10T10:00:00Z",
      emise: "2021-03-15T10:00:00Z",
      payee: new Date("2021-04-01"),
      rapport: "2021-03-20",
    });
    expect((await constater(new Date("2021-05-01"))).creees).toBe(2);
  });
  it("plafond atteint : la personne présentée reçoit la sienne", async () => {
    await coop({ plafondBeneficiaires: 1 });
    await deux();
    await constater();
    const p2 = await nouvelApporteur(signe("2020-01-05T10:00:00Z"));
    await presenter(parrain, p2);
    await deux(p2);
    await constater();
    expect((await primes()).filter((p) => p.presenteId === p2).map((p) => p.apporteurId)).toEqual([
      p2,
    ]);
  });
  it("tiers : alerte, jamais refus", async () => {
    await coop();
    const l = await deux();
    await prisma.commissionApporteur.updateMany({
      where: { id: { in: l } },
      data: { montantCents: PRIME },
    });
    await constater();
    expect(h.alertes).toContain("challenge_presentation_tiers");
    expect(await valider()).toEqual({ ok: true });
  });
  it("contrat de qui présente fini entre commande et facture : due aux deux", async () => {
    await coop();
    await deux();
    await maj(parrain, { resilieAt: new Date("2020-01-12T10:00:00Z") });
    await constater();
    expect(await etat()).toEqual(["parrain:a_valider", "presente:a_valider"]);
  });
  it("contrat de la personne présentée fini entre commande et facture : due aux deux", async () => {
    await coop();
    await deux();
    await maj(presente, { resilieAt: new Date("2020-01-12T10:00:00Z") });
    await constater();
    expect(await etat()).toEqual(["parrain:a_valider", "presente:a_valider"]);
  });
  it("contrat de qui présente fini AVANT la commande : rien à personne", async () => {
    await coop();
    await deux();
    await maj(parrain, { resilieAt: new Date("2020-01-05T10:00:00Z") });
    await constater();
    expect(await etat()).toEqual([]);
  });
  it("signature avant la publication : rien", async () => {
    await coop({ debutLe: new Date("2020-01-01"), publieAt: new Date("2020-01-01") });
    await deux();
    await constater();
    expect(await etat()).toEqual([]);
  });
  it("signature après le dernier jour, ou après l'archivage : rien", async () => {
    await coop({ finLe: new Date("2019-11-30") });
    await deux();
    await constater();
    expect(await etat()).toEqual([]);
    await coop({ statut: "archive", archiveAt: new Date("2019-11-15T10:00:00Z") });
    await constater();
    expect(await etat()).toEqual([]);
  });
  it("archivé après la signature : la prime reste due", async () => {
    await coop({ statut: "archive", archiveAt: new Date("2019-12-20T10:00:00Z") });
    await deux();
    expect((await constater()).creees).toBe(2);
  });
  it("payée hier, rapport ancien : attente", async () => {
    await journee(presente);
    await journee(presente, { payee: new Date(Date.now() - 86_400_000) });
    await prisma.challengeApporteur.update({
      where: { id: challengeId },
      data: { paiementJusquAu: new Date("2099-12-31") },
    });
    await constater();
    expect(await valider()).toMatchObject({ ok: false, code: "attente_rapport" });
  });
  it("plafond, deux personnes présentées en même temps : une seule place", async () => {
    challengeId = await nouveauChallenge({ plafondBeneficiaires: 1 });
    const p2 = await nouvelApporteur(signe("2019-12-01T10:00:00Z"));
    await presenter(parrain, p2);
    await deux();
    await deux(p2);
    await Promise.all([1, 2, 3, 4].map(() => constater()));
    await constater();
    expect((await primes()).filter((p) => p.apporteurId === parrain)).toHaveLength(1);
    expect(await primes()).toHaveLength(3);
  });
  it("la personne présentée n'a pas un contrat qui prévoit ces primes : pas de prime à qui présente", async () => {
    await coop();
    await deux();
    await constater();
    h.nonCouverts.add(presente);
    expect((await valider(parrain)).ok).toBe(false);
  });
  it("plafond dépassé par une réouverture : les premières restent validables", async () => {
    challengeId = await nouveauChallenge({ plafondBeneficiaires: 1 });
    const [, b] = await deux();
    await constater();
    await prisma.commissionApporteur.update({ where: { id: b! }, data: { statut: "annulee" } });
    await constater();
    const p2 = await nouvelApporteur(signe("2019-12-01T10:00:00Z"));
    await presenter(parrain, p2);
    await deux(p2);
    await constater();
    await journee(presente);
    await constater();
    const deParrain = (await primes()).filter((p) => p.apporteurId === parrain);
    const r = [];
    for (const p of deParrain) r.push(await actions.validerPrime(p.id, true));
    expect(r.filter((x) => x.ok)).toHaveLength(1);
  });
  it("la marque « rétablie » survit au refus du contrôle", async () => {
    await deux();
    await constater();
    const { id } = await primeDe(parrain);
    await prisma.challengePrime.update({ where: { id }, data: { motif: "motif (rétablie)" } });
    h.nonCouverts.add(presente);
    await valider();
    expect((await primeDe(parrain)).motif).toContain("(rétablie)");
  });
  it("plafond : ne repart pas à zéro au 1er janvier", async () => {
    await coop({ plafondBeneficiaires: 1, finLe: new Date("2021-06-30") });
    await deux();
    await constater();
    const p2 = await nouvelApporteur(signe("2020-12-01T10:00:00Z"));
    await presenter(parrain, p2);
    await deux(p2, {
      commandee: "2021-01-10T10:00:00Z",
      emise: "2021-01-15T10:00:00Z",
      payee: new Date("2021-01-20"),
      rapport: "2021-01-22",
    });
    await constater(new Date("2021-03-01"));
    expect((await primes()).filter((p) => p.apporteurId === parrain)).toHaveLength(1);
  });
  it("fenêtre au jour de Paris : signé le 01/08 à 00 h 30, commande le 31/01 comptée", async () => {
    await maj(presente, signe("2019-07-31T22:30:00Z"));
    await deux(presente, {
      commandee: "2020-01-31T10:00:00Z",
      emise: "2020-02-02T10:00:00Z",
      payee: new Date("2020-02-03"),
    });
    expect((await constater()).creees).toBe(2);
  });
  it("le passage quotidien crée les primes", async () => {
    await deux();
    const { etapeConstatPrimes } =
      await import("@/features/apporteurs-reseau/constat-primes-etape");
    await etapeConstatPrimes(PENDANT);
    expect(await primes()).toHaveLength(2);
  });
  it("isolation : deux qui présentent, le même client", async () => {
    const b = await nouvelApporteur();
    const pb = await nouvelApporteur(signe("2019-12-01T10:00:00Z"));
    await presenter(b, pb);
    await deux();
    await journee(pb);
    await constater();
    expect((await primes()).map((p) => p.apporteurId).sort()).toEqual([parrain, presente].sort());
    await journee(pb);
    await constater();
    const lues = await primes();
    expect(lues).toHaveLength(4);
    const f = (id: string) =>
      (lues.find((p) => p.apporteurId === id)!.preuves as Array<{ factureId: string }>).map(
        (x) => x.factureId,
      );
    expect(f(b).some((x) => f(parrain).includes(x))).toBe(false);
    expect(f(b).sort()).toEqual(f(pb).sort());
  });
  it("seconde Journée remplacée : payable et atteint suivent", async () => {
    const [, b] = await deux();
    await constater();
    await prisma.commissionApporteur.update({ where: { id: b! }, data: { statut: "annulee" } });
    await journee(presente, {
      emise: "2020-02-10T10:00:00Z",
      payee: new Date("2020-02-20"),
      rapport: "2020-02-15",
    });
    await constater();
    expect((await primeDe(parrain)).payableLe).toEqual(new Date("2020-03-21"));
  });

  it("avenant accepté après la fin, ou sans date : refus ; accepté à temps : validable", async () => {
    await maj(presente, { signatureApporteur: { version: "2.11" } });
    await deux();
    await constater();
    const id = randomUUID();
    const avenant = (accepteAt: Date | null) =>
      prisma.apporteurAvenant.upsert({
        where: { id },
        update: { accepteAt },
        create: {
          id,
          apporteurId: presente,
          numero: 1,
          versionCible: "2.13",
          versionDepart: "2.11",
          texteAvenant: "essai",
          texteAvenantSha256: "0".repeat(64),
          texteContratSha256: "0".repeat(64),
          statut: "accepte",
          accepteAt,
        },
      });
    try {
      await avenant(new Date("2021-01-02T10:00:00Z"));
      expect(await valider()).toMatchObject({ ok: false, code: "avenant_hors_delai" });
      await avenant(null);
      expect(await valider()).toMatchObject({ ok: false, code: "avenant_sans_date" });
      await avenant(new Date("2020-12-31T10:00:00Z"));
      expect(await valider()).toEqual({ ok: true });
    } finally {
      await prisma.apporteurAvenant.deleteMany({ where: { id } });
    }
  });

  it("verrou du plafond : deux personnes présentées traitées en même temps, une seule place", async () => {
    challengeId = await nouveauChallenge({ plafondBeneficiaires: 1 });
    const p2 = await nouvelApporteur(signe("2019-12-01T10:00:00Z"));
    await presenter(parrain, p2);
    await deux();
    await deux(p2);
    const contexte = new AsyncLocalStorage<string>();
    h.seule.lire = () => contexte.getStore();
    // L'écriture est ralentie : sans verrou, les deux passages compteraient la place libre.
    await prisma.$executeRawUnsafe(
      "CREATE OR REPLACE FUNCTION essai_lenteur() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM pg_sleep(0.3); RETURN NEW; END $$",
    );
    await prisma.$executeRawUnsafe(
      "CREATE TRIGGER essai_lenteur BEFORE INSERT ON challenges_primes FOR EACH ROW EXECUTE FUNCTION essai_lenteur()",
    );
    try {
      await Promise.all([presente, p2].map((p) => contexte.run(p, () => constater())));
    } finally {
      h.seule.lire = () => undefined;
      await prisma.$executeRawUnsafe("DROP TRIGGER essai_lenteur ON challenges_primes");
      await prisma.$executeRawUnsafe("DROP FUNCTION essai_lenteur()");
    }
    expect((await primes()).filter((p) => p.apporteurId === parrain)).toHaveLength(1);
    expect((await primes()).filter((p) => p.apporteurId !== parrain)).toHaveLength(2);
  });

  it("2e Journée remboursée, la suivante commandée après la fin d'un contrat : à reprendre", async () => {
    await journee(presente);
    const b = await journee(presente, { payee: new Date("2020-01-21T10:00:00Z") });
    await journee(presente, {
      commandee: "2020-02-10T10:00:00Z",
      emise: "2020-02-11T10:00:00Z",
      payee: new Date("2020-02-20T10:00:00Z"),
      rapport: "2020-02-15",
    });
    await maj(parrain, { resilieAt: new Date("2020-02-01T10:00:00Z") });
    await constater();
    expect(await valider()).toEqual({ ok: true });
    await prisma.commissionApporteur.update({ where: { id: b }, data: { statut: "annulee" } });
    await constater();
    const { id, statut } = await primeDe(parrain);
    expect(statut).toBe("a_reprendre");
    expect(await actions.confirmerReprisePrime(id, "contrat fini")).toEqual({ ok: true });
  });

  it("suspendue à la main puis levée : comptée sur les Journées de la personne présentée", async () => {
    vi.stubEnv("APPORTEUR_ENCAISSEMENT_REJETE_ENABLED", "true");
    try {
      const { leverSuspension } = await import("@/features/apporteurs-reseau/litige");
      await deux();
      await constater();
      expect(await valider()).toEqual({ ok: true });
      const { id } = (await sommes(parrain))[0]!;
      await prisma.commissionApporteur.update({
        where: { id },
        data: { litigeDepuis: new Date(), litigeMotif: "à la main" },
      });
      expect(await leverSuspension(id)).toEqual({ ok: true });
    } finally {
      vi.stubEnv("APPORTEUR_ENCAISSEMENT_REJETE_ENABLED", "false");
    }
  });

  const jumeau = async (de: string, champ: "siren" | "iban" | "telephone") => {
    const val =
      champ === "siren"
        ? (await prisma.apporteurReseau.findUniqueOrThrow({ where: { id: de } })).siren
        : champ === "iban"
          ? "FR7600000000000000000000099"
          : "+33600000099";
    await maj(de, { [champ]: val });
    return nouvelApporteur({ ...signe("2019-12-01T10:00:00Z"), [champ]: val });
  };
  const couper = (id: string) =>
    prisma.presentationContact.updateMany({
      where: { presenteId: id },
      data: { coupeLe: new Date(), coupeMotif: "auto-présentation" },
    });
  for (const champ of ["siren", "iban", "telephone"] as const)
    it(`deux comptes (${champ}) pour une personne : une prime par personne`, async () => {
      await coop();
      const p2 = await jumeau(presente, champ);
      await presenter(parrain, p2);
      await deux();
      await deux(p2);
      await constater();
      for (const p of await primes()) await actions.validerPrime(p.id, true);
      expect((await sommes(parrain)).length).toBe(1);
    });
  it("second compte d'une personne déjà sous contrat, non présentée : rien", async () => {
    await coop();
    const ancien = await nouvelApporteur({ signeParSocieteAt: new Date("2018-01-01") });
    const { siren } = await prisma.apporteurReseau.findUniqueOrThrow({ where: { id: ancien } });
    await maj(presente, { siren });
    await deux();
    await constater();
    expect(await etat()).toEqual([]);
  });
  it("lien enregistré APRÈS la signature : rien", async () => {
    await coop();
    await prisma.presentationContact.updateMany({
      where: { presenteId: presente },
      data: { presenteLe: new Date("2020-01-05"), source: "console" },
    });
    await deux();
    await constater();
    expect(await etat()).toEqual([]);
  });
  it("client de la personne présentée elle-même : ne compte pas", async () => {
    await coop();
    const { siren } = await prisma.apporteurReseau.findUniqueOrThrow({ where: { id: presente } });
    await deux(presente, { client: await nouveauClient(siren!) });
    await constater();
    expect(await etat()).toEqual([]);
  });
  it("lien coupé : sa prime en attente ne prend pas de place au plafond", async () => {
    challengeId = await nouveauChallenge({ plafondBeneficiaires: 1 });
    await deux();
    await constater();
    await couper(presente);
    const p2 = await nouvelApporteur(signe("2019-12-01T10:00:00Z"));
    await presenter(parrain, p2);
    await deux(p2);
    await constater();
    expect(
      (await primes()).filter((p) => p.apporteurId === parrain && p.presenteId === p2),
    ).toHaveLength(1);
  });
  it("à reprendre, puis qui présente est effacé : le gel tient", async () => {
    const c2 = await nouveauClient();
    await journee(presente);
    await journee(presente, { client: c2 });
    await constater();
    expect(await valider(presente)).toEqual({ ok: true });
    const { siren } = await prisma.apporteurReseau.findUniqueOrThrow({ where: { id: parrain } });
    await prisma.client.update({ where: { id: c2 }, data: { siren } });
    await constater();
    expect((await primeDe(presente)).statut).toBe("a_reprendre");
    await prisma.presentationContact.updateMany({
      where: { presenteId: presente },
      data: { coupeLe: new Date(), coupeMotif: "effacement RGPD", presentateurId: null },
    });
    await maj(parrain, { effaceLe: new Date() });
    await constater();
    expect((await primeDe(presente)).statut).toBe("a_reprendre");
    expect((await sommes(presente))[0]!.litigeDepuis).not.toBeNull();
  });
  it("lien coupé pendant la validation : pas de versement", async () => {
    await deux();
    await constater();
    const { id } = await primeDe(parrain);
    let clic: Promise<unknown> = Promise.resolve();
    await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`prime-challenge:${id}`}))`;
        clic = actions.validerPrime(id, true);
        for (let i = 0; i < 100; i++) {
          const [r] = await tx.$queryRaw<
            Array<{ n: bigint }>
          >`SELECT count(*) n FROM pg_locks l JOIN pg_database d ON d.oid = l.database WHERE locktype = 'advisory' AND NOT granted AND d.datname = current_database()`;
          if (Number(r!.n) > 0) break;
          await new Promise((f) => setTimeout(f, 50));
        }
        await couper(presente);
      },
      { timeout: 20000 },
    );
    await clic;
    expect(await sommes(parrain)).toHaveLength(0);
  });
  it("passage rejoué, simultané avec les deux validations : deux sommes, pas plus", async () => {
    await deux();
    await constater();
    const a = await primeDe(parrain);
    const b = await primeDe(presente);
    await Promise.all([
      constater(),
      actions.validerPrime(a.id, true),
      actions.validerPrime(b.id, true),
      constater(),
      actions.validerPrime(a.id, true),
      actions.validerPrime(b.id, true),
    ]);
    await constater();
    await constater();
    expect(await primes()).toHaveLength(2);
    expect(await sommes(parrain)).toHaveLength(1);
    expect(await sommes(presente)).toHaveLength(1);
  });
  for (const [nom, data] of [
    ["effacée", { effaceLe: new Date() }],
    ["dossier d'essai", { noteInterne: "ESSAI recette du jour" }],
  ] as const)
    for (const qui of ["presente", "parrain"] as const)
      it(`${qui} ${nom} après le constat : validation refusée des deux côtés`, async () => {
        await deux();
        await constater();
        await maj(qui === "presente" ? presente : parrain, data);
        expect(await valider(parrain)).toMatchObject({ ok: false, code: "presentation_coupee" });
        expect(await valider(presente)).toMatchObject({
          ok: false,
          code:
            qui === "parrain" && nom === "effacée"
              ? "presentation_a_verifier"
              : "presentation_coupee",
        });
      });
  it("auto-présentation découverte après le constat (même IBAN) : refus", async () => {
    await deux();
    await constater();
    await maj(parrain, { iban: "FR7600000000000000000000099" });
    await maj(presente, { iban: "FR76 0000 0000 0000 0000 0000 099" });
    expect(await valider(parrain)).toMatchObject({ ok: false, code: "presentation_coupee" });
  });
  it("une personne présentée, deux challenges de présentation : une seule prime par côté", async () => {
    await deux();
    await constater();
    await valider(parrain);
    const premier = challengeId;
    challengeId = await nouveauChallenge();
    await constater();
    expect(await primes()).toHaveLength(0);
    challengeId = premier;
    expect(await primes()).toHaveLength(2);
  });
  it("export RGPD de qui présente : ni date ni nombre de Journées de l'autre personne", async () => {
    const { hashEmailForLookup } = await import("@/lib/security/email-hash");
    const { exporterReseauApporteurPour } = await import("@/lib/rgpd-reseau-apporteur");
    const email = `${parrain}@exemple.invalid`;
    await maj(parrain, { emailHash: hashEmailForLookup(email)! });
    await journee(presente);
    await deux();
    await constater();
    const x = await exporterReseauApporteurPour(email);
    const p = (x.apporteur as unknown as { primesChallenge: Array<Record<string, unknown>> })
      .primesChallenge[0]!;
    expect(p).not.toHaveProperty("atteintLe");
    expect(p).not.toHaveProperty("nbJournees");
    expect(p).not.toHaveProperty("payableLe");
  });

  const effacerParrain = async () => {
    await prisma.presentationContact.updateMany({
      where: { presentateurId: parrain },
      data: { coupeLe: new Date(), coupeMotif: "effacement RGPD", presentateurId: null },
    });
    await maj(parrain, { effaceLe: new Date() });
  };
  it("qui présente effacé avant la validation : à vérifier, ni payée ni refusée, alerte", async () => {
    await deux();
    await constater();
    await effacerParrain();
    await constater();
    expect((await primeDe(presente)).statut).toBe("a_valider");
    expect(await valider(presente)).toMatchObject({ ok: false, code: "presentation_a_verifier" });
    expect(await sommes(presente)).toHaveLength(0);
    expect(h.alertes).toContain("challenge_presentation_a_verifier");
  });
  it("qui présente effacé avant le constat : aucune prime créée, mais une alerte", async () => {
    await deux();
    await effacerParrain();
    expect((await constater()).creees).toBe(0);
    expect(h.alertes).toContain("challenge_presentation_a_verifier");
  });
  it("même personne découverte après la validation : alerte, sans geler", async () => {
    await deux();
    await constater();
    expect(await valider(parrain)).toEqual({ ok: true });
    await maj(parrain, { iban: "FR7600000000000000000000099" });
    await maj(presente, { iban: "FR7600000000000000000000099" });
    await constater();
    expect(h.alertes).toContain("challenge_presentation_meme_personne");
    expect((await primeDe(parrain)).statut).toBe("validee");
    expect((await sommes(parrain))[0]!.litigeDepuis).toBeNull();
  });
  it("coordonnée illisible après la validation : un remboursement gèle quand même la prime", async () => {
    const [, seconde] = await deux();
    await constater();
    expect(await valider(parrain)).toEqual({ ok: true });
    await maj(presente, { iban: "enc:v1:00:00:00" });
    await prisma.commissionApporteur.update({
      where: { id: seconde! },
      data: { statut: "annulee" },
    });
    await constater();
    expect((await primeDe(parrain)).statut).toBe("a_reprendre");
    expect((await sommes(parrain))[0]!.litigeDepuis).not.toBeNull();
  });
  it("qui présente effacé, Journée remboursée puis remplacée : de nouveau à vérifier, alerte", async () => {
    const [, seconde] = await deux();
    await constater();
    await effacerParrain();
    await prisma.commissionApporteur.update({
      where: { id: seconde! },
      data: { statut: "annulee" },
    });
    await constater();
    expect((await primeDe(presente)).statut).toBe("refusee");
    h.alertes.length = 0;
    await journee(presente);
    await constater();
    expect((await primeDe(presente)).statut).toBe("a_valider");
    expect(h.alertes).toContain("challenge_presentation_a_verifier");
    expect(await valider(presente)).toMatchObject({ ok: false, code: "presentation_a_verifier" });
    expect(await sommes(presente)).toHaveLength(0);
  });
  it("qui présente effacé, prime refusée par une personne : elle le reste", async () => {
    await deux();
    await constater();
    await effacerParrain();
    const { id } = await primeDe(presente);
    await prisma.challengePrime.update({
      where: { id },
      data: { statut: "refusee", motif: "décision", decideePar: "adm-1" },
    });
    await constater();
    expect((await primeDe(presente)).statut).toBe("refusee");
  });
  it("contrat fini avant la commande, appris après le constat : validation refusée", async () => {
    await deux();
    await constater();
    await maj(parrain, { resilieAt: new Date("2020-01-05T10:00:00Z") });
    expect(await valider(parrain)).toMatchObject({ ok: false, code: "contrat" });
    expect(await valider(presente)).toMatchObject({ ok: false, code: "contrat" });
  });
  it("même personne, qui présente a signé APRÈS la personne présentée : validation refusée", async () => {
    await maj(parrain, signe("2019-12-15T10:00:00Z"));
    await deux();
    await constater();
    await maj(parrain, { iban: "FR7600000000000000000000099" });
    await maj(presente, { iban: "FR7600000000000000000000099" });
    expect(await valider(parrain)).toMatchObject({ ok: false, code: "presentation_coupee" });
  });
  it("rejet en cours pendant la validation : la prime de présentation n'est pas payée", async () => {
    vi.stubEnv("APPORTEUR_ENCAISSEMENT_REJETE_ENABLED", "true");
    const [, seconde] = await deux();
    await constater();
    const { factureId } = await prisma.commissionApporteur.findUniqueOrThrow({
      where: { id: seconde! },
    });
    let validation!: ReturnType<typeof valider>;
    await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "factures_formation" WHERE id = ${factureId}::uuid FOR UPDATE`;
        await tx.factureFormation.update({
          where: { id: factureId },
          data: { statut: "en_retard", paidAt: null },
        });
        validation = valider(parrain);
        await new Promise((r) => setTimeout(r, 700));
      },
      { timeout: 10_000 },
    );
    expect(await validation).toMatchObject({ ok: false, code: "compte_baisse" });
    expect(await sommes(parrain)).toHaveLength(0);
    vi.stubEnv("APPORTEUR_ENCAISSEMENT_REJETE_ENABLED", "false");
  }, 30_000);
});
