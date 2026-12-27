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
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  alertes: [] as string[],
  indicateur: null as null | { etat: "vert" | "rouge"; motif: string },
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
  voiesDesPrimes: async (a: Array<{ id: string }>) => new Map(a.map((x) => [x.id, "autofacture"])),
  apporteursCouvertsParLesPrimes: async (l: Array<{ id: string }>) => new Set(l.map((a) => a.id)),
}));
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
        ...data,
      },
    });
    return id;
  };

  const presenter = async (presentateurId: string, presenteId: string) =>
    prisma.presentationContact.create({
      data: { presentateurId, presenteId, source: "lien" },
    });

  const nouveauChallenge = async (data: Record<string, unknown> = {}) => {
    const id = randomUUID();
    challenges.push(id);
    await prisma.challengeApporteur.create({
      data: {
        id,
        titre: "Présentation d'essai",
        debutLe: new Date("2020-01-01"),
        finLe: new Date("2020-12-31"),
        paiementJusquAu: new Date("2021-03-31"),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        niveau: "cooptation",
        seuil: 2,
        primeHtCents: PRIME,
        reglement: "Règlement d'essai.",
        statut: "publie",
        publieAt: new Date("2020-01-01"),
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
  }

  /** Une Journée commandée, facturée, payée, avec sa commission et son dossier de garantie. */
  const journee = async (apporteurId: string, o: Options = {}) => {
    const client = o.client ?? clientId;
    const suffixe = randomUUID().slice(0, 18);
    const lignes = [
      {
        offreCode: "journee-ia",
        designation: "Journée IA",
        quantite: 1,
        prixUnitaireHtCents: 100_000,
      },
    ];
    const devis = await prisma.devis.create({
      data: {
        numero: `ESSAI-D-${suffixe}`,
        clientId: client,
        lignes,
        montantTotalHtCents: 100_000,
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
        montantHtCents: 100_000,
        statut: "payee",
        emiseAt: new Date("2020-01-15T10:00:00Z"),
        paidAt: o.payee ?? new Date("2020-01-20T10:00:00Z"),
        activite: "audit",
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
        montantTvaCents: 20_000,
        montantTtcCents: 120_000,
        tvaExoneree: false,
        regimeTva: "assujetti",
      },
    });
    const rapport = o.rapport === undefined ? "2020-01-22" : o.rapport;
    await prisma.garantieJourneeIa.create({
      data: {
        clientId: client,
        devisId: devis.id,
        prixHtCents: 100_000,
        seuilHtCents: 100_000,
        dateJournee: new Date("2020-01-15"),
        ...(rapport ? { rapportRemisLe: new Date(rapport) } : {}),
        ...(o.demande ? { demandeRecueLe: new Date("2020-02-01") } : {}),
      },
    });
    const c = await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: facture.id,
        activite: "formation",
        factureHtCents: 100_000,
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

  it("fenêtre de 6 mois : commande la veille de l'échéance oui, le jour même non", async () => {
    // Contresignature le 01/12/2019 : la fenêtre ferme au 01/06/2020.
    await journee(presente, { commandee: "2020-05-31T10:00:00Z" });
    const tard = await journee(presente, { commandee: "2020-06-01T10:00:00Z" });
    expect((await constater()).creees).toBe(0);
    await prisma.commissionApporteur.update({ where: { id: tard }, data: { statut: "annulee" } });
    await journee(presente, { commandee: "2020-05-31T10:00:00Z" });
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

    challengeId = await nouveauChallenge({ plafondBeneficiaires: 2 });
    const troisieme = await nouvelApporteur({
      signeParSocieteAt: new Date("2019-12-01T10:00:00Z"),
    });
    await presenter(parrain, troisieme);
    await deux(troisieme);
    expect((await constater()).creees).toBe(0);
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

  it("règle du tiers : des commissions trop faibles retiennent la prime de qui a présenté", async () => {
    const [a, b] = await deux();
    await prisma.commissionApporteur.updateMany({
      where: { id: { in: [a!, b!] } },
      data: { montantCents: PRIME },
    });
    await constater();
    expect(await valider(parrain)).toMatchObject({ ok: false, code: "regle_du_tiers" });
    expect(await valider(presente)).toEqual({ ok: true });
  });

  it("R45 bis : rouge après le jalon, validation suspendue avec un motif ; vert, possible", async () => {
    await deux();
    await constater();
    h.indicateur = { etat: "rouge", motif: "essai" };
    expect(await valider()).toMatchObject({ ok: false, code: "jalon_rouge" });
    expect(await primeDe(parrain)).toMatchObject({
      statut: "a_valider",
      motif: expect.stringContaining("suspendues"),
    });
    h.indicateur = null;
    expect(await valider()).toMatchObject({ ok: false, code: "indicateur_absent" });
    h.indicateur = { etat: "vert", motif: "essai" };
    expect(await valider()).toEqual({ ok: true });
  });

  it("R45 bis : avant le jalon, l'indicateur n'est pas regardé", async () => {
    await prisma.challengeApporteur.update({
      where: { id: challengeId },
      data: { publieAt: new Date() },
    });
    await deux();
    await constater();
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
});
