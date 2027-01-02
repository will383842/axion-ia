/**
 * La prime du mois comprise, BRANCHÉE : constat, gestes de la console et dates promises, contre un vrai
 * Postgres. Montants, dates et personnes INVENTÉS. L'année est tirée au sort.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/challenge-prime-comprise-branchement-postgres.spec.ts
 */
import { randomInt, randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  alertes: [] as Array<{ code: string; jobId: string; message: string; cibleId: string }>,
  admin: "7a1c2e90-4a4a-4b7e-9c31-0f6a1b2c3d4e",
  /** Le compte de Journées de chaque lecture des niveaux d'une personne. */
  lectures: [] as Array<{ apporteurId: string; nbJournees: number }>,
}));
vi.mock("@/features/apporteurs-reseau/challenge-prime-comprise", async (original) => {
  const m =
    await original<typeof import("@/features/apporteurs-reseau/challenge-prime-comprise")>();
  return {
    ...m,
    lireNiveauxDeLaPersonne: (o: Parameters<typeof m.lireNiveauxDeLaPersonne>[0]) => {
      h.lectures.push({ apporteurId: o.apporteurId, nbJournees: o.nbJournees });
      return m.lireNiveauxDeLaPersonne(o);
    },
  };
});
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: h.admin, role: "super_admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async (a: (typeof h.alertes)[number]) => {
    h.alertes.push(a);
    return true;
  },
}));
vi.mock("@/features/apporteurs-reseau/commissions", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/commissions")>()),
  demanderVigilance: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/avoir-client", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/avoir-client")>()),
  prevenirAjustement: vi.fn(),
  prevenirRetenue: vi.fn(),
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

import {
  empreinteChallenge,
  MOTIF_REFUS_RECOMPTE,
} from "@/features/apporteurs-reseau/challenge-regles";

const AN = 3000 + randomInt(5000);
const J = (mois: string, jour: string) => `${AN}-${mois}-${jour}`;
const D = (j: string, heure = "10:00") => new Date(`${j}T${heure}:00.000Z`);

const DEMARRAGE = [
  [1, 110],
  [2, 220],
  [3, 330],
  [4, 440],
  [8, 900],
  [12, 1_700],
] as const;
const MARS = [
  [3, 130],
  [5, 470],
  [12, 1_700],
] as const;
const paliersDe = (l: ReadonlyArray<readonly [number, number]>) =>
  l.map(([seuil, euros], i) => ({ marche: i + 1, seuil, montantHtCents: euros * 100 }));

const PAIEMENT =
  "La prime est versée au plus tard le 10 du mois qui suit le paiement en entier de la dernière Journée.";
const PHRASE_1 = `Les montants des niveaux à 8 et à 12 journées comprennent la prime du challenge de mars ${AN}.`;
const PHRASE_2 = `Tant qu'une de vos journées facturées en mars ${AN} attend son paiement, et jusqu'au 15 mai ${AN} au plus tard, ces niveaux ne sont pas versés.`;
const REGLEMENT = `Règlement inventé. ${PHRASE_1} ${PHRASE_2} ${PAIEMENT}`;
const SANS_PHRASES = `Règlement inventé. ${PAIEMENT}`;

describe.skipIf(!jetable)("prime comprise branchée : constat, console, dates", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let constat: typeof import("@/features/apporteurs-reseau/challenge-constat");
  let etapes: typeof import("@/features/apporteurs-reseau/challenge-premiers-pas");
  let actions: typeof import("@/features/apporteurs-reseau/actions-primes-console");
  let echeance: typeof import("@/features/apporteurs-reseau/echeance-prime");
  let recue: typeof import("@/features/apporteurs-reseau/facture-recue");
  const challenges: string[] = [];
  const personnes: string[] = [];
  let mensuel = "";
  let demarrage = "";

  async function creerChallenge(o: {
    niveau: "mensuel" | "demarrage";
    debut: string;
    fin: string;
    paiement: string;
    niveaux: ReadonlyArray<readonly [number, number]>;
    reglement?: string;
    statut?: string;
    archiveAt?: Date;
    /** Une version 2 publiée : la version 1 ne portait que les premiers niveaux. */
    version1?: ReadonlyArray<readonly [number, number]>;
  }): Promise<string> {
    const id = randomUUID();
    challenges.push(id);
    const regle = {
      titre: "Challenge d'essai",
      debutLe: o.debut,
      finLe: o.fin,
      paiementJusquAu: o.paiement,
      produit: "journee-ia" as const,
      critere: "facturees_dans_la_periode" as const,
      seuil: o.niveaux[0]![0],
      primeHtCents: o.niveaux[0]![1] * 100,
      reglement: o.reglement ?? "Règlement d'essai.",
    };
    await prisma.challengeApporteur.create({
      data: {
        ...regle,
        id,
        debutLe: D(o.debut, "00:00"),
        finLe: D(o.fin, "00:00"),
        paiementJusquAu: D(o.paiement, "00:00"),
        reglementSha256: empreinteChallenge(regle, paliersDe(o.niveaux)),
        niveau: o.niveau,
        version: o.version1 ? 2 : 1,
        ...(o.niveau === "demarrage"
          ? { dureeIndividuelleJours: 122, departAuPlusTotLe: D(o.debut, "00:00") }
          : {}),
        statut: o.statut ?? "publie",
        publieAt: D(o.debut, "08:00"),
        ...(o.archiveAt ? { archiveAt: o.archiveAt } : {}),
      },
    });
    const versions = o.version1 ? [o.version1, o.niveaux] : [o.niveaux];
    for (const [i, liste] of versions.entries())
      await prisma.challengePalier.createMany({
        data: paliersDe(liste).map((p) => ({
          challengeId: id,
          versionReglement: i + 1,
          rang: p.marche,
          seuilJournees: p.seuil,
          montantHtCents: p.montantHtCents,
          libelle: `Palier ${p.marche}`,
        })),
      });
    return id;
  }

  /** Un apporteur signé qui a présenté une entreprise (son client). */
  async function personne() {
    const id = randomUUID();
    const clientId = randomUUID();
    personnes.push(id);
    const siren = String(randomInt(100_000_000, 999_999_999));
    await prisma.apporteurReseau.create({
      data: {
        id,
        prenom: "Alex",
        nom: "Essai",
        email: `${id}@exemple.invalid`,
        emailHash: id,
        statut: "signe",
        siren: "123456789",
        signeParSocieteAt: new Date("2019-01-02T10:00:00Z"),
      },
    });
    await prisma.client.create({
      data: {
        id: clientId,
        numero: `ESSAI-C-${clientId.slice(0, 18)}`,
        raisonSociale: "Client d'essai",
        siren,
      },
    });
    await prisma.presentationEntreprise.create({
      data: {
        apporteurId: id,
        siren,
        denomination: "Client d'essai",
        personneNom: "x",
        personneEmail: "x",
        recueAt: new Date("2019-02-01T10:00:00Z"),
        statut: "confirmee",
        confirmeeAt: new Date("2019-02-02T10:00:00Z"),
        protegeeJusquAt: D(J("12", "31")),
      },
    });
    return { id, clientId };
  }
  type Personne = Awaited<ReturnType<typeof personne>>;

  /** Une commande de `journees` Journées, facturée un jour, payée ou non (avec sa commission). */
  async function commande(
    p: Personne,
    journees: number,
    factureeLe: string,
    payeeLe: string | null,
  ) {
    const lignes = [
      {
        offreCode: "journee-ia",
        designation: "Journée IA",
        quantite: journees,
        prixUnitaireHtCents: 100_000,
      },
    ];
    const ht = 100_000 * journees;
    const suffixe = randomUUID().slice(0, 18);
    const devis = await prisma.devis.create({
      data: {
        numero: `ESSAI-D-${suffixe}`,
        clientId: p.clientId,
        lignes,
        montantTotalHtCents: ht,
        mentionTva: "TVA 20 %",
        dateValidite: D(J("12", "31")),
        journeeIa: true,
      },
    });
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `ESSAI-F-${suffixe}`,
        clientId: p.clientId,
        devisId: devis.id,
        lignes,
        montantHtCents: ht,
        statut: payeeLe ? "payee" : "emise",
        emiseAt: D(factureeLe),
        paidAt: payeeLe ? D(payeeLe) : null,
        activite: "audit",
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
        montantTvaCents: ht / 5,
        montantTtcCents: ht + ht / 5,
        tvaExoneree: false,
        regimeTva: "assujetti",
      },
    });
    if (payeeLe) await commissionner(p, facture.id, ht);
    return { facture, devis, lignes, ht };
  }
  const commissionner = (p: Personne, factureId: string, ht: number) =>
    prisma.commissionApporteur.create({
      data: {
        apporteurId: p.id,
        factureId,
        activite: "formation",
        factureHtCents: ht,
        montantCents: 1_000,
        statut: "due",
      },
    });

  async function payer(p: Personne, c: Awaited<ReturnType<typeof commande>>, le: string) {
    await prisma.factureFormation.update({
      where: { id: c.facture.id },
      data: { statut: "payee", paidAt: D(le) },
    });
    await commissionner(p, c.facture.id, c.ht);
  }

  /** Remboursement total : avoir, et commission annulée. */
  async function rembourser(p: Personne, c: Awaited<ReturnType<typeof commande>>) {
    await prisma.factureFormation.create({
      data: {
        numero: `ESSAI-A-${randomUUID().slice(0, 18)}`,
        clientId: p.clientId,
        avoirDeId: c.facture.id,
        lignes: c.lignes,
        montantHtCents: -c.ht,
        statut: "emise",
        emiseAt: D(J("04", "02")),
        activite: "audit",
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
        montantTvaCents: -c.ht / 5,
        montantTtcCents: -(c.ht + c.ht / 5),
        tvaExoneree: false,
        regimeTva: "assujetti",
      },
    });
    await prisma.commissionApporteur.updateMany({
      where: { factureId: c.facture.id },
      data: { statut: "annulee" },
    });
  }

  /** Une commission de prime virée (ou autre statut) sur le challenge du mois. */
  const virement = (p: Personne, cents: number, statut = "versee", palier?: string) =>
    prisma.commissionApporteur.create({
      data: {
        apporteurId: p.id,
        factureId: randomUUID(),
        activite: "prime_challenge",
        palier: palier ?? `challenge:${mensuel}`,
        factureHtCents: 0,
        montantCents: cents,
        statut: statut as "versee",
      },
    });

  const ilEst = (jour: string) => vi.setSystemTime(D(jour, "09:00"));

  /** Le passage quotidien, pour ce qui nous concerne, dans son ordre. */
  async function passage(jour: string, challengeId = demarrage) {
    ilEst(jour);
    await constat.constaterChallenges(D(jour, "09:00"), { challengeId });
    await etapes.etapeConstatFranchissement(D(jour, "09:00"));
  }
  const primeDe = (p: Personne, challengeId = demarrage) =>
    prisma.challengePrime.findFirst({ where: { challengeId, apporteurId: p.id } });
  const laPrime = async (p: Personne, challengeId = demarrage) => {
    const x = await primeDe(p, challengeId);
    if (!x) throw new Error("prime absente");
    return x;
  };
  const versements = async (p: Personne, challengeId = demarrage) =>
    prisma.challengePrimeVersement.findMany({
      where: { primeId: (await laPrime(p, challengeId)).id },
      orderBy: { palierRang: "asc" },
    });
  const lignesDe = async (p: Personne, challengeId = demarrage) =>
    (await versements(p, challengeId)).map((v) => [v.palierRang, v.montantHtCents / 100, v.statut]);
  const alertesDe = (code: string, cibleId: string) =>
    new Set(h.alertes.filter((a) => a.code === code && a.cibleId === cibleId).map((a) => a.jobId));

  /** 4 ventes de mars payées, une 5e impayée, 8 d'avril payées ; au 20/04 la prime de 440 est validée. */
  async function tardif(id = demarrage) {
    const p = await personne();
    await commande(p, 4, J("03", "10"), J("03", "20"));
    const cinquieme = await commande(p, 1, J("03", "25"), null);
    await commande(p, 8, J("04", "05"), J("04", "12"));
    await passage(J("04", "20"), id);
    const prime = await laPrime(p, id);
    expect(prime).toMatchObject({ statut: "a_valider", montantHtCents: 44_000, palierRang: 4 });
    expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
    await passage(J("04", "20"), id);
    expect(await lignesDe(p)).toEqual([[4, 440, "validee"]]);
    return { p, cinquieme, prime };
  }
  /** La date promise d'une ligne, lue par les deux lecteurs : échéance et facture reçue. */
  async function promesses(versementId: string) {
    const v = await prisma.challengePrimeVersement.findUniqueOrThrow({
      where: { id: versementId },
    });
    const [e] = await echeance.echeancesPrimes(
      [{ activite: "prime_challenge", factureId: versementId }],
      D(J("03", "01")),
    );
    await prisma.commissionApporteur.update({
      where: { id: v.commissionId! },
      data: {
        autofactureAttenteMotif: (
          await import("@/features/apporteurs-reseau/contrat-primes-reglement")
        ).MOTIF_FACTURE_APPORTEUR,
        statut: "due",
      },
    });
    const [f] = await recue.lirePrimesAttendues({ ids: [v.commissionId!] });
    // La base est partagée : la ligne ne reste pas « en attente de facture » pour les autres essais.
    await prisma.commissionApporteur.update({
      where: { id: v.commissionId! },
      data: { autofactureAttenteMotif: null },
    });
    return { echeance: e!.promise?.toISOString().slice(0, 10), recue: f!.datePromise };
  }

  beforeAll(async () => {
    for (const n of ["CONSOLE", "PRIMES", "PALIERS"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    vi.useFakeTimers({ toFake: ["Date"] });
    ({ prisma } = await import("@/lib/prisma"));
    constat = await import("@/features/apporteurs-reseau/challenge-constat");
    etapes = await import("@/features/apporteurs-reseau/challenge-premiers-pas");
    actions = await import("@/features/apporteurs-reseau/actions-primes-console");
    echeance = await import("@/features/apporteurs-reseau/echeance-prime");
    recue = await import("@/features/apporteurs-reseau/facture-recue");
    await prisma.adminUser.upsert({
      where: { id: h.admin },
      create: {
        id: h.admin,
        email: "essai-comprise@exemple.invalid",
        passwordHash: "x",
        name: "Essai",
        role: "super_admin",
      },
      update: {},
    });
    mensuel = await creerChallenge({
      niveau: "mensuel",
      debut: J("03", "01"),
      fin: J("03", "31"),
      paiement: J("05", "15"),
      niveaux: MARS,
      reglement: SANS_PHRASES,
    });
    demarrage = await creerChallenge({
      niveau: "demarrage",
      debut: J("03", "01"),
      fin: J("06", "30"),
      paiement: J("07", "31"),
      niveaux: DEMARRAGE,
      reglement: REGLEMENT,
    });
  });
  beforeEach(() => {
    h.alertes.length = 0;
    ilEst(J("04", "20"));
  });
  afterAll(async () => {
    await prisma.challengeApporteur.updateMany({
      where: { id: { in: challenges } },
      data: { statut: "brouillon" },
    });
    vi.useRealTimers();
    vi.unstubAllEnvs();
    await prisma.$disconnect();
  });

  it.each([
    [3, 5, 130, 770],
    [3, 9, 130, 1_570],
    [5, 3, 470, 440],
    [5, 7, 470, 1_230],
    [12, 0, 1_700, 440],
    [12, 4, 1_700, 440],
    [0, 12, 0, 1_700],
  ])("%i ventes en mars, %i après : jamais trop", async (mars, apres, j, dem) => {
    const p = await personne();
    if (mars) await commande(p, mars, J("03", "10"), J("03", "20"));
    if (apres) await commande(p, apres, J("04", "10"), J("04", "18"));
    await passage(J("04", "20"));
    await passage(J("04", "20"));
    const prime = await laPrime(p);
    expect(prime.montantHtCents! / 100).toBe(dem);
    // Quatre premiers niveaux + mars, ou le niveau publié atteint : le plus grand des deux au plus.
    const n = mars + apres;
    const publie = DEMARRAGE.filter(([s]) => n >= s).at(-1)![1];
    const quatre = DEMARRAGE.slice(0, 4)
      .filter(([s]) => n >= s)
      .at(-1)![1];
    expect(dem + j).toBeLessThanOrEqual(Math.max(publie, quatre + j));
    expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
    await passage(J("04", "21"));
    expect(await lignesDe(p)).toEqual([[prime.palierRang, dem, "validee"]]);
  });

  it("5e vente payée le 10/05 : un complément de 790, une fois, promis le 10/06", async () => {
    const { p, cinquieme } = await tardif();
    await payer(p, cinquieme, J("05", "10"));
    await passage(J("05", "10"));
    await passage(J("05", "11"));
    expect(await lignesDe(p)).toEqual([
      [4, 440, "validee"],
      [6, 790, "a_valider"],
    ]);
    const prime = await laPrime(p);
    const complement = (await versements(p))[1]!;
    expect(await actions.validerPrime(prime.id, true, "", complement.id)).toEqual({ ok: true });
    await passage(J("05", "12"));
    expect(await lignesDe(p)).toEqual([
      [4, 440, "validee"],
      [6, 790, "validee"],
    ]);
    expect(await promesses(complement.id)).toEqual({
      echeance: J("06", "10"),
      recue: J("06", "10"),
    });
  });

  it("jamais payée : rien le 15/05, 1 130 le 16/05, rien de plus les 17 et 18 ; payée le 20/05 : 1 570", async () => {
    const { p, cinquieme, prime } = await tardif();
    await passage(J("05", "15"));
    expect(await lignesDe(p)).toEqual([[4, 440, "validee"]]);
    for (const j of ["16", "17", "18"]) {
      await passage(J("05", j));
      expect(await lignesDe(p)).toEqual([
        [4, 440, "validee"],
        [6, 1_130, "a_valider"],
      ]);
    }
    await payer(p, cinquieme, J("05", "20"));
    await passage(J("05", "21"));
    const complement = (await versements(p))[1]!;
    expect(complement.montantHtCents).toBe(113_000);
    expect(await actions.validerPrime(prime.id, true, "", complement.id)).toEqual({ ok: true });
    expect((await laPrime(p)).montantHtCents).toBe(157_000);
    expect(await promesses(complement.id)).toEqual({
      echeance: J("06", "10"),
      recue: J("06", "10"),
    });
  });

  it("payée en entier sans jamais de commission : attendue jusqu'au 17/05, puis l'attente finit", async () => {
    const { p, cinquieme } = await tardif();
    await prisma.factureFormation.update({
      where: { id: cinquieme.facture.id },
      data: { statut: "payee", paidAt: D(J("05", "10")) },
    });
    for (const j of ["11", "15", "16", "17"]) {
      await passage(J("05", j));
      expect(await lignesDe(p)).toEqual([[4, 440, "validee"]]);
    }
    await passage(J("05", "18"));
    expect(await lignesDe(p)).toEqual([
      [4, 440, "validee"],
      [6, 1_130, "a_valider"],
    ]);
  });

  /** Lance un geste pendant que le verrou des ventes est tenu : il attend, puis réussit. */
  async function attendLeVerrou(p: Personne, geste: () => Promise<unknown>) {
    let liberer = () => {};
    let pris = () => {};
    const tenu = new Promise<void>((r) => (pris = r));
    const fin = new Promise<void>((r) => (liberer = r));
    const verrou = prisma.$transaction(
      async (tx) => {
        await constat.verrouDesVentes(tx, p.id);
        pris();
        await fin;
      },
      { timeout: 60_000 },
    );
    await tenu;
    let fini = false;
    const clic = geste().finally(() => (fini = true));
    await new Promise((r) => setTimeout(r, 1_500));
    expect(fini).toBe(false);
    liberer();
    await verrou;
    expect(await clic).toMatchObject({ ok: true });
  }

  it.each([
    // Les ventes du mois l'emportent : 3 valent 130, la pièce de 2 ne vaut rien et ne s'ajoute pas.
    { journeesPieces: 2, attendu: 13_000 },
    // Les pièces l'emportent : 5 valent 470, les 3 ventes du mois ne s'ajoutent pas.
    { journeesPieces: 5, attendu: 47_000 },
  ])(
    "prime du mois créée à la main : le plus haut des deux comptes ($journeesPieces)",
    async ({ journeesPieces, attendu }) => {
      const p = await personne();
      await commande(p, 3, J("03", "10"), J("03", "20"));
      const avant = await commande(p, journeesPieces, J("02", "10"), J("02", "20"));
      await prisma.challengePrime.create({
        data: {
          challengeId: mensuel,
          apporteurId: p.id,
          statut: "a_valider",
          creeePar: h.admin,
          motif: "[à la main] essai",
          atteintLe: D(J("03", "10"), "00:00"),
          nbJournees: journeesPieces,
          preuves: [
            { factureId: avant.facture.id, numero: avant.facture.numero, journees: journeesPieces },
          ],
          palierRang: 1,
          montantHtCents: 13_000,
        },
      });
      const r = await (
        await import("@/features/apporteurs-reseau/challenge-prime-comprise")
      ).lirePrimeCompriseDe({
        challenge: await prisma.challengeApporteur.findUniqueOrThrow({ where: { id: demarrage } }),
        apporteurId: p.id,
        aujourdhui: J("04", "20"),
        recompter: constat.recompterPrime,
      });
      expect(r).toMatchObject({ etat: "lue", primeHtCents: attendu });
    },
  );

  it("première validation à un niveau visé : pas avant le 10 qui suit la fin de l'attente", async () => {
    const p = await personne();
    await commande(p, 1, J("03", "25"), J("05", "10"));
    await commande(p, 12, J("04", "05"), J("04", "12"));
    await passage(J("05", "11"));
    const prime = await laPrime(p);
    expect(prime).toMatchObject({ palierRang: 6, montantHtCents: 170_000 });
    expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
    const [e] = await echeance.echeancesPrimes(
      [{ activite: "prime_challenge", factureId: prime.id }],
      D(J("05", "11")),
    );
    expect(e!.promise?.toISOString().slice(0, 10)).toBe(J("06", "10"));
    const { commissionId } = await laPrime(p);
    const { MOTIF_FACTURE_APPORTEUR } =
      await import("@/features/apporteurs-reseau/contrat-primes-reglement");
    await prisma.commissionApporteur.update({
      where: { id: commissionId! },
      data: { autofactureAttenteMotif: MOTIF_FACTURE_APPORTEUR, statut: "due" },
    });
    const [f] = await recue.lirePrimesAttendues({ ids: [commissionId!] });
    await prisma.commissionApporteur.update({
      where: { id: commissionId! },
      data: { autofactureAttenteMotif: null },
    });
    expect(f!.datePromise).toBe(J("06", "10"));
  });

  it("prime à valider, plus aucune vente : refus automatique, aucune exception", async () => {
    const p = await personne();
    const c = await commande(p, 2, J("04", "05"), J("04", "12"));
    await passage(J("04", "20"));
    expect(await laPrime(p)).toMatchObject({ statut: "a_valider" });
    await prisma.commissionApporteur.deleteMany({ where: { factureId: c.facture.id } });
    await prisma.factureFormation.delete({ where: { id: c.facture.id } });
    // Après le dernier jour de création : aucune prime ne peut plus naître.
    await passage(J("09", "01"));
    expect(await laPrime(p)).toMatchObject({
      statut: "refusee",
      motif: MOTIF_REFUS_RECOMPTE,
      decideePar: null,
    });
  });

  it("« décider une Journée » attend le verrou des ventes", async () => {
    const p = await personne();
    const c = await commande(p, 5, J("03", "10"), J("03", "20"));
    await passage(J("04", "20"), mensuel);
    await attendLeVerrou(p, () =>
      actions.deciderJournee({
        challengeId: mensuel,
        apporteurId: p.id,
        numeroFacture: c.facture.numero,
        geste: "ecarter",
        journees: 1,
        motif: "motif d'essai",
      }),
    );
  });

  describe("départ : 5 ventes en mars, 8 après, démarrage 1 230", () => {
    async function depart() {
      const p = await personne();
      const mars = [];
      for (let i = 0; i < 5; i++) mars.push(await commande(p, 1, J("03", "10"), J("03", "20")));
      await commande(p, 8, J("04", "05"), J("04", "12"));
      await passage(J("04", "20"));
      const prime = await laPrime(p);
      expect(prime.montantHtCents).toBe(123_000);
      return { p, mars, prime };
    }
    const primeMars = (p: Personne, donnees: Record<string, unknown>) =>
      prisma.challengePrime.create({
        data: {
          challengeId: mensuel,
          apporteurId: p.id,
          atteintLe: D(J("03", "20"), "00:00"),
          nbJournees: 5,
          preuves: [],
          palierRang: 2,
          montantHtCents: 47_000,
          statut: "a_valider",
          ...donnees,
        },
      });
    const apres = async (p: Personne) => (await laPrime(p)).montantHtCents! / 100;

    it("une vente de mars remboursée, rien de viré : 1 570", async () => {
      const { p, mars } = await depart();
      await rembourser(p, mars[0]!);
      await passage(J("04", "21"));
      expect(await apres(p)).toBe(1_570);
    });
    it("la même, mars déjà viré : 1 230", async () => {
      const { p, mars } = await depart();
      await primeMars(p, { statut: "validee" });
      await virement(p, 47_000);
      await rembourser(p, mars[0]!);
      await passage(J("04", "21"));
      expect(await apres(p)).toBe(1_230);
    });
    it("mars refusé par une personne : 1 700 ; corrigé à 300 : 1 400", async () => {
      const a = await depart();
      await primeMars(a.p, { statut: "refusee", motif: "Motif d'essai", decideePar: h.admin });
      await passage(J("04", "21"));
      expect(await apres(a.p)).toBe(1_700);
      const b = await depart();
      await primeMars(b.p, {
        montantCorrigeHtCents: 30_000,
        correctionCode: "erreur_calcul",
        correctionMotif: "Motif d'essai",
        corrigeePar: h.admin,
        corrigeeAt: D(J("04", "20")),
      });
      await passage(J("04", "21"));
      expect(await apres(b.p)).toBe(1_400);
    });
    it("déjà validé à ce niveau : aucun second complément, une alerte du reste dû", async () => {
      const { p, mars, prime } = await depart();
      expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
      await rembourser(p, mars[0]!);
      await passage(J("04", "21"));
      await passage(J("04", "22"));
      expect(await lignesDe(p)).toEqual([[6, 1_230, "validee"]]);
      expect(alertesDe("challenge_prime_comprise_reste_du", prime.id)).toEqual(
        new Set([`challenge-prime-comprise-reste-du-${prime.id}-34000`]),
      );
    });
    it("ramener au niveau atteint : la somme qui reste après la prime du mois", async () => {
      const { p, prime } = await depart();
      expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
      await prisma.commissionApporteur.updateMany({
        where: { apporteurId: p.id, palier: `challenge:${demarrage}` },
        data: {
          autofactureNumero: `ESSAI-AF-${randomUUID().slice(0, 12)}`,
          autofactureEmiseAt: D(J("04", "20")),
        },
      });
      await primeMars(p, { statut: "validee" });
      await virement(p, 60_000);
      await passage(J("04", "21"));
      await attendLeVerrou(p, () => actions.ramenerAuNiveau(prime.id, "autofacture trop haute"));
      expect(await apres(p)).toBe(1_100);
    });
    it("viré, puis la prime du mois monte : alerte du trop versé, rien d'autre", async () => {
      const { p, prime } = await depart();
      expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
      await prisma.commissionApporteur.updateMany({
        where: { apporteurId: p.id, palier: `challenge:${demarrage}` },
        data: { statut: "versee" },
      });
      await primeMars(p, { statut: "validee" });
      await virement(p, 60_000);
      await passage(J("04", "21"));
      await passage(J("04", "22"));
      expect(await lignesDe(p)).toEqual([[6, 1_230, "validee"]]);
      expect(await apres(p)).toBe(1_230);
      expect(alertesDe("challenge_prime_comprise_trop_verse", prime.id).size).toBe(1);
    });
  });

  it("date : le niveau sauté inutile ne donne pas sa date (10/07)", async () => {
    const p = await personne();
    await commande(p, 5, J("03", "10"), J("04", "20"));
    await passage(J("04", "22"));
    const prime = await laPrime(p);
    expect(prime.montantHtCents).toBe(44_000);
    expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
    await commande(p, 3, J("04", "23"), J("04", "25"));
    await commande(p, 4, J("05", "20"), J("06", "03"));
    await passage(J("06", "05"));
    const complement = (await versements(p))[1]!;
    expect(complement).toMatchObject({ palierRang: 6, montantHtCents: 79_000 });
    expect(await actions.validerPrime(prime.id, true, "", complement.id)).toEqual({ ok: true });
    expect(await promesses(complement.id)).toEqual({
      echeance: J("07", "10"),
      recue: J("07", "10"),
    });
  });

  describe("gestes de la console", () => {
    /** Une prime « à valider » restée au niveau publié alors qu'une vente de mars attend. */
    async function enAttente() {
      const p = await personne();
      await commande(p, 4, J("03", "10"), J("03", "20"));
      await commande(p, 1, J("03", "25"), null);
      await commande(p, 8, J("04", "05"), J("04", "12"));
      await passage(J("04", "20"));
      const prime = await laPrime(p);
      return { p, prime };
    }

    it("un niveau visé demandé pendant l'attente : refus, rien n'est écrit", async () => {
      const { p, prime } = await enAttente();
      await prisma.challengePrime.update({
        where: { id: prime.id },
        data: { palierRang: 6, montantHtCents: 170_000 },
      });
      expect(await actions.validerPrime(prime.id, true)).toMatchObject({
        ok: false,
        code: "prime_comprise_en_attente",
        message:
          "Une vente de ce mois attend encore son paiement : ce niveau se valide plus tard. Les autres niveaux restent possibles.",
      });
      expect(await versements(p)).toEqual([]);
      expect((await laPrime(p)).statut).toBe("a_valider");
    });

    it("la prime du mois change pendant le clic : somme_changee, rien n'est écrit", async () => {
      const p = await personne();
      await commande(p, 5, J("03", "10"), J("03", "20"));
      await commande(p, 7, J("04", "05"), J("04", "12"));
      await passage(J("04", "20"));
      const prime = await laPrime(p);
      let liberer = () => {};
      let pris = () => {};
      const tenu = new Promise<void>((r) => (pris = r));
      const fin = new Promise<void>((r) => (liberer = r));
      const verrou = prisma.$transaction(
        async (tx) => {
          await constat.verrouDesVentes(tx, p.id);
          pris();
          await fin;
        },
        { timeout: 60_000 },
      );
      await tenu;
      let fini = false;
      const clic = actions.validerPrime(prime.id, true).finally(() => (fini = true));
      await new Promise((r) => setTimeout(r, 3_000));
      expect(fini).toBe(false);
      await prisma.challengePrime.create({
        data: {
          challengeId: mensuel,
          apporteurId: p.id,
          atteintLe: D(J("03", "20"), "00:00"),
          nbJournees: 5,
          preuves: [],
          palierRang: 2,
          montantHtCents: 60_000,
          montantCorrigeHtCents: 60_000,
          correctionCode: "erreur_calcul",
          correctionMotif: "Motif d'essai",
          corrigeePar: h.admin,
          corrigeeAt: D(J("04", "20")),
          statut: "a_valider",
        },
      });
      liberer();
      await verrou;
      expect(await clic).toMatchObject({ ok: false, code: "somme_changee" });
      expect(await versements(p)).toEqual([]);
    });

    it("les gestes sur l'autre prime attendent le verrou des ventes", async () => {
      const p = await personne();
      await commande(p, 5, J("03", "10"), J("03", "20"));
      await passage(J("04", "20"), mensuel);
      const autre = await laPrime(p, mensuel);
      for (const geste of [
        () => actions.corrigerMontantPrime(autre.id, 30_000, "erreur_calcul", "motif d'essai"),
        () => actions.retirerCorrection(autre.id, "motif d'essai"),
        () => actions.refuserPrime(autre.id, "motif d'essai"),
        () => actions.retablirPrime(autre.id, "motif d'essai"),
      ]) {
        let liberer = () => {};
        let pris = () => {};
        const tenu = new Promise<void>((r) => (pris = r));
        const fin = new Promise<void>((r) => (liberer = r));
        const verrou = prisma.$transaction(
          async (tx) => {
            await constat.verrouDesVentes(tx, p.id);
            pris();
            await fin;
          },
          { timeout: 60_000 },
        );
        await tenu;
        let fini = false;
        const clic = geste().finally(() => (fini = true));
        await new Promise((r) => setTimeout(r, 1_500));
        expect(fini).toBe(false);
        liberer();
        await verrou;
        expect(await clic).toMatchObject({ ok: true });
      }
    });

    it("deux clics au même instant sur les deux primes : total exact, aucun blocage", async () => {
      const p = await personne();
      await commande(p, 5, J("03", "10"), J("03", "20"));
      await commande(p, 7, J("04", "05"), J("04", "12"));
      await passage(J("04", "20"));
      await passage(J("04", "20"), mensuel);
      const [a, b] = await Promise.all([
        actions.validerPrime((await laPrime(p)).id, true),
        actions.validerPrime((await laPrime(p, mensuel)).id, true),
      ]);
      expect([a.ok, b.ok]).toEqual([true, true]);
      expect((await laPrime(p)).montantHtCents).toBe(123_000);
      expect((await laPrime(p, mensuel)).montantHtCents).toBe(47_000);
    });

    it("correction de mars pendant la validation : total exact après le passage", async () => {
      const p = await personne();
      await commande(p, 5, J("03", "10"), J("03", "20"));
      await commande(p, 7, J("04", "05"), J("04", "12"));
      await passage(J("04", "20"));
      await passage(J("04", "20"), mensuel);
      const [a, b] = await Promise.all([
        actions.validerPrime((await laPrime(p)).id, true),
        actions.corrigerMontantPrime(
          (await laPrime(p, mensuel)).id,
          60_000,
          "erreur_calcul",
          "motif d'essai",
        ),
      ]);
      expect(b.ok).toBe(true);
      if (!a.ok) {
        expect(a.code).toBe("somme_changee");
        expect(await actions.validerPrime((await laPrime(p)).id, true)).toEqual({ ok: true });
      }
      await passage(J("04", "21"));
      expect((await laPrime(p)).montantHtCents).toBe(110_000);
    });

    it("créée à la main : jamais le montant commun à un niveau visé", async () => {
      const p = await personne();
      const pieces = [(await commande(p, 5, J("03", "10"), J("03", "20"))).facture.numero];
      pieces.push((await commande(p, 7, J("04", "05"), J("04", "12"))).facture.numero);
      expect(await actions.creerPrimeManuelle(demarrage, p.id, pieces, "motif d'essai")).toEqual({
        ok: true,
      });
      expect((await laPrime(p)).montantHtCents).toBe(123_000);
      const q = await personne();
      const autres = [(await commande(q, 8, J("04", "05"), J("04", "12"))).facture.numero];
      await commande(q, 1, J("03", "25"), null);
      expect(
        await actions.creerPrimeManuelle(demarrage, q.id, autres, "motif d'essai"),
      ).toMatchObject({ ok: false, code: "prime_comprise_en_attente" });
      expect(await primeDe(q)).toBeNull();
    });

    it("correction retirée d'un niveau devenu inutile : le plus haut niveau en dessous", async () => {
      const p = await personne();
      await commande(p, 5, J("03", "10"), J("03", "20"));
      await commande(p, 3, J("04", "05"), J("04", "12"));
      await passage(J("04", "20"));
      const prime = await laPrime(p);
      await prisma.challengePrime.update({
        where: { id: prime.id },
        data: {
          palierRang: 5,
          montantHtCents: 50_000,
          montantCorrigeHtCents: 50_000,
          correctionCode: "erreur_calcul",
          correctionMotif: "Motif d'essai",
          corrigeePar: h.admin,
          corrigeeAt: D(J("04", "20")),
        },
      });
      expect(await actions.retirerCorrection(prime.id, "motif d'essai")).toEqual({ ok: true });
      expect(await laPrime(p)).toMatchObject({ palierRang: 4, montantHtCents: 44_000 });
    });

    it("garder, confirmer une reprise et reprendre pour fraude attendent aussi", async () => {
      const prete = async () => {
        const p = await personne();
        await commande(p, 5, J("03", "10"), J("03", "20"));
        await passage(J("04", "20"), mensuel);
        const prime = await laPrime(p, mensuel);
        expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
        return { p, prime };
      };
      const aReprendre = async (id: string) => {
        await prisma.challengePrimeVersement.updateMany({
          where: { primeId: id },
          data: { statut: "a_reprendre" },
        });
        await prisma.challengePrime.update({ where: { id }, data: { statut: "a_reprendre" } });
      };
      const a = await prete();
      await aReprendre(a.prime.id);
      await attendLeVerrou(a.p, () => actions.garderPrime(a.prime.id, "motif d'essai"));
      const b = await prete();
      await prisma.commissionApporteur.updateMany({
        where: { apporteurId: b.p.id, palier: `challenge:${mensuel}` },
        data: { statut: "versee" },
      });
      await attendLeVerrou(b.p, () =>
        actions.reprendrePrimePourFraude(b.prime.id, "motif d'essai"),
      );
      const c = await prete();
      await aReprendre(c.prime.id);
      // La vente remboursée : le compte est repassé sous le seuil, la reprise se confirme.
      await prisma.commissionApporteur.updateMany({
        where: { apporteurId: c.p.id, activite: "formation" },
        data: { statut: "annulee" },
      });
      await attendLeVerrou(c.p, () => actions.confirmerReprisePrime(c.prime.id, "motif d'essai"));
    });

    it("« Améliorer pour tous » sans les phrases : le message exact arrive à la fiche", async () => {
      const id = await creerChallenge({
        niveau: "demarrage",
        debut: J("03", "01"),
        fin: J("06", "30"),
        paiement: J("07", "31"),
        niveaux: DEMARRAGE.slice(0, 4),
        reglement: SANS_PHRASES,
      });
      const fd = new FormData();
      fd.set("challengeId", id);
      fd.set("confirmer", "oui");
      for (const [seuil, euros] of DEMARRAGE) {
        fd.append("seuil", String(seuil));
        fd.append("montant", String(euros));
      }
      fd.set("complement", "Deux niveaux de plus.");
      fd.set("motif", "motif d'essai");
      await expect(actions.appliquerAmeliorationAction(fd)).rejects.toMatchObject({
        digest: expect.stringContaining("erreur=amelioration_prime_comprise"),
      });
      await prisma.challengeApporteur.update({ where: { id }, data: { statut: "brouillon" } });
      const { messageErreur } = await import("@/features/apporteurs-reseau/challenge-messages");
      expect(messageErreur("amelioration_prime_comprise")).toBe(
        "Ajoutez les deux phrases sur la prime du mois : sans elles, les deux primes s'additionnent.",
      );
    });
  });

  /** Ce que la personne reçoit ou recevra : toutes ses primes, sans les lignes éteintes. */
  const totalDu = async (p: Personne) =>
    (
      await prisma.commissionApporteur.findMany({
        where: {
          apporteurId: p.id,
          activite: "prime_challenge",
          statut: { notIn: ["annulee", "retenue", "reprise"] },
        },
      })
    ).reduce((n, c) => n + (c.montantCents ?? 0), 0) / 100;
  const commandes = async (p: Personne, n: number, facturee: string, payee: string) => {
    const l = [];
    for (let i = 0; i < n; i++) l.push(await commande(p, 1, facturee, payee));
    return l;
  };
  const validee = async (p: Personne, challengeId = demarrage) => {
    const prime = await laPrime(p, challengeId);
    expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
    return prime;
  };
  /** Mars constaté puis validé au 20/04. */
  const marsValide = async (p: Personne, euros: number) => {
    await passage(J("04", "20"), mensuel);
    const prime = await validee(p, mensuel);
    expect((await laPrime(p, mensuel)).montantHtCents).toBe(euros * 100);
    return prime;
  };
  /** Deux passages de plus, sur les deux challenges : plus rien ne bouge. */
  const deuxPassages = async (p: Personne, total: number) => {
    for (const j of ["25", "26"]) {
      await passage(J("04", j), mensuel);
      await passage(J("04", j));
      expect(await totalDu(p)).toBe(total);
    }
  };
  /** Réécrit le règlement du démarrage, empreinte comprise. */
  async function ecrireReglement(reglement: string) {
    const id = demarrage;
    const c = await prisma.challengeApporteur.findUniqueOrThrow({ where: { id } });
    const jour = (d: Date) => d.toISOString().slice(0, 10);
    await prisma.challengeApporteur.update({
      where: { id },
      data: {
        reglement,
        reglementSha256: empreinteChallenge(
          {
            titre: c.titre,
            debutLe: jour(c.debutLe),
            finLe: jour(c.finLe),
            paiementJusquAu: jour(c.paiementJusquAu!),
            produit: "journee-ia",
            critere: "facturees_dans_la_periode",
            seuil: c.seuil,
            primeHtCents: c.primeHtCents,
            reglement,
          },
          paliersDe(DEMARRAGE),
        ),
      },
    });
  }

  /** Le même challenge avec un autre règlement, le temps de `essai`. */
  async function avecReglement(reglement: string, essai: () => Promise<void>) {
    await ecrireReglement(reglement);
    try {
      await essai();
    } finally {
      await ecrireReglement(REGLEMENT);
    }
  }

  /** Ces personnes gardent des ventes libres : sans elles, les challenges des essais suivants restent seuls. */
  function rangerLesVentes() {
    let debut = 0;
    beforeAll(() => void (debut = personnes.length));
    afterAll(() =>
      prisma.commissionApporteur.updateMany({
        where: { apporteurId: { in: personnes.slice(debut) }, activite: "formation" },
        data: { statut: "annulee" },
      }),
    );
  }

  describe("argent 1 : lecture illisible, aucun rang visé versé, même en version 1", () => {
    rangerLesVentes();
    /** 5 ventes en mars (470 validée), 7 ensuite. */
    async function cinqPuisSept() {
      const p = await personne();
      await commande(p, 5, J("03", "10"), J("03", "20"));
      await commande(p, 7, J("04", "05"), J("04", "12"));
      await marsValide(p, 470);
      return p;
    }
    const messages = () =>
      h.alertes
        .filter((a) => a.code === "challenge_prime_comprise_illisible" && a.cibleId === demarrage)
        .map((a) => a.message);

    it.each([
      ["date de paiement différente", REGLEMENT.replace("15 mai", "16 mai")],
      ["la phrase des niveaux seule", `Règlement inventé. ${PHRASE_1} ${PAIEMENT}`],
    ])("%s : 440 versés, total 910 ; corrigé, total 1 700", async (_n, reglement) => {
      await avecReglement(reglement, async () => {
        const p = await cinqPuisSept();
        await passage(J("04", "20"));
        await validee(p);
        expect(await totalDu(p)).toBe(910);
        expect(messages()[0]).toContain("Les niveaux à 8 et à 12 Journées ne sont pas versés");
        await deuxPassages(p, 910);
        await ecrireReglement(REGLEMENT);
        await passage(J("04", "27"));
        const complement = (await versements(p)).at(-1)!;
        expect(complement).toMatchObject({ palierRang: 6, montantHtCents: 79_000 });
        expect(await actions.validerPrime((await laPrime(p)).id, true, "", complement.id)).toEqual({
          ok: true,
        });
        expect(await totalDu(p)).toBe(1_700);
      });
    });

    it("deux challenges couvrent le mois : total 910", async () => {
      const p = await cinqPuisSept();
      const second = await creerChallenge({
        niveau: "mensuel",
        debut: J("03", "01"),
        fin: J("03", "31"),
        paiement: J("05", "15"),
        niveaux: MARS,
        reglement: SANS_PHRASES,
      });
      try {
        await passage(J("04", "20"));
        await validee(p);
        expect(await totalDu(p)).toBe(910);
        await deuxPassages(p, 910);
      } finally {
        await prisma.challengeApporteur.update({
          where: { id: second },
          data: { statut: "brouillon" },
        });
      }
    });

    it.each([
      ["la phrase de l'attente seule", `Règlement inventé. ${PHRASE_2} ${PAIEMENT}`],
      ["un seuil visé qui n'est pas un niveau", REGLEMENT.replace("à 12", "à 13")],
    ])("%s : aucun niveau de plus, total 470", async (_n, reglement) => {
      await avecReglement(SANS_PHRASES, async () => {
        const p = await cinqPuisSept();
        const q = await personne();
        await commande(q, 2, J("04", "05"), J("04", "12"));
        await passage(J("04", "20"));
        const r = await personne();
        // Validée à 220 tant que tout se lisait, puis les phrases deviennent illisibles.
        await validee(q);
        await ecrireReglement(reglement);
        await commande(q, 2, J("04", "06"), J("04", "13"));
        await commande(r, 2, J("04", "05"), J("04", "12"));
        expect(await actions.validerPrime((await laPrime(p)).id, true)).toMatchObject({
          ok: false,
          code: "prime_comprise_illisible",
        });
        await deuxPassages(p, 470);
        expect(await lignesDe(q)).toEqual([[2, 220, "validee"]]);
        expect(await primeDe(r)).toBeNull();
        expect(messages()[0]).toContain("aucun niveau de plus que ceux déjà validés");
      });
    });

    it("« Améliorer pour tous » : phrases qui ne se lisent pas ou sans challenge unique, refus clair", async () => {
      const MESSAGE =
        "Les phrases sur la prime du mois ne se lisent pas, ou ne désignent pas un seul challenge de ce mois, avec la même date de paiement. Corrigez-les : rien n'a changé.";
      const ameliorer = async (complement: string) => {
        const id = await creerChallenge({
          niveau: "demarrage",
          debut: J("03", "01"),
          fin: J("06", "30"),
          paiement: J("07", "31"),
          niveaux: DEMARRAGE.slice(0, 4),
          reglement: SANS_PHRASES,
        });
        const r = await actions.appliquerAmelioration(
          id,
          { paliers: paliersDe(DEMARRAGE), complement },
          "motif d'essai",
        );
        await prisma.challengeApporteur.update({ where: { id }, data: { statut: "brouillon" } });
        return r;
      };
      for (const texte of [PHRASE_1, `${PHRASE_1} ${PHRASE_2.replace("15 mai", "16 mai")}`])
        expect(await ameliorer(texte)).toMatchObject({ ok: false, message: MESSAGE });
      expect(await ameliorer(`${PHRASE_1} ${PHRASE_2}`)).toEqual({ ok: true });
      const { messageErreur } = await import("@/features/apporteurs-reseau/challenge-messages");
      expect(messageErreur("amelioration_prime_comprise_illisible")).toBe(MESSAGE);
    });
  });

  describe("argent 2 : la prime du mois gardée, à reprendre ou suspendue", () => {
    rangerLesVentes();
    /** 5 ventes en mars, 470 validée, `rendues` remboursées, constat de mars passé. */
    async function rembourse(rendues: number, surAutofacture = false) {
      const p = await personne();
      const mars = await commandes(p, 5, J("03", "10"), J("03", "20"));
      const prime = await marsValide(p, 470);
      if (surAutofacture)
        await prisma.commissionApporteur.updateMany({
          where: { apporteurId: p.id, palier: `challenge:${mensuel}` },
          data: {
            autofactureNumero: `ESSAI-AF-${randomUUID().slice(0, 12)}`,
            autofactureEmiseAt: D(J("04", "20")),
          },
        });
      for (const c of mars.slice(0, rendues)) await rembourser(p, c);
      await passage(J("04", "21"), mensuel);
      return { p, prime };
    }
    const avril = (p: Personne, n: number) => commande(p, n, J("04", "10"), J("04", "18"));

    it("gardée, pas encore virée : 1 230, total 1 700 ; virée, rien ne bouge", async () => {
      const { p, prime } = await rembourse(3);
      expect((await laPrime(p, mensuel)).statut).toBe("a_reprendre");
      expect(await actions.garderPrime(prime.id, "motif d'essai")).toEqual({ ok: true });
      await avril(p, 10);
      await passage(J("04", "22"));
      await validee(p);
      expect(await totalDu(p)).toBe(1_700);
      await deuxPassages(p, 1_700);
      await prisma.commissionApporteur.updateMany({
        where: { apporteurId: p.id, palier: `challenge:${mensuel}` },
        data: { statut: "versee" },
      });
      await deuxPassages(p, 1_700);
    });

    it.each([false, true])(
      "démarrage validé avant la décision, puis mars gardée : total 1 700 (autofacture : %s)",
      async (surAutofacture) => {
        const { p, prime } = await rembourse(3, surAutofacture);
        await avril(p, 10);
        await passage(J("04", "22"));
        await validee(p);
        expect(await actions.garderPrime(prime.id, "motif d'essai")).toEqual({ ok: true });
        expect(await totalDu(p)).toBe(1_700);
        await deuxPassages(p, 1_700);
      },
    );

    it("reprise confirmée : plus rien en mars, démarrage 1 700, total 1 700", async () => {
      const { p, prime } = await rembourse(3);
      await avril(p, 10);
      await passage(J("04", "22"));
      expect((await laPrime(p)).montantHtCents).toBe(123_000);
      expect(await actions.confirmerReprisePrime(prime.id, "motif d'essai")).toMatchObject({
        ok: true,
      });
      await passage(J("04", "23"));
      await validee(p);
      expect(await totalDu(p)).toBe(1_700);
      await deuxPassages(p, 1_700);
    });

    it("gardée puis le compte remonte au-dessus : le complément compte aussi, total 1 700", async () => {
      const { p, prime } = await rembourse(3);
      expect(await actions.garderPrime(prime.id, "motif d'essai")).toEqual({ ok: true });
      await commande(p, 10, J("03", "28"), J("04", "18"));
      await passage(J("04", "22"), mensuel);
      const c = (await versements(p, mensuel)).at(-1)!;
      expect(c).toMatchObject({ palierRang: 3, montantHtCents: 123_000, statut: "a_valider" });
      await passage(J("04", "22"));
      // 12 ventes en mars : la prime du mois vaut 1 700, il reste le niveau à 4 (témoin du tableau).
      expect((await laPrime(p)).montantHtCents).toBe(44_000);
    });

    it("sur autofacture, suspendue, niveau baissé à 130 : ce qui reste dû (130) compte, total 1 700", async () => {
      const { p, prime } = await rembourse(2, true);
      const [ligne] = await prisma.commissionApporteur.findMany({
        where: { apporteurId: p.id, palier: `challenge:${mensuel}` },
      });
      expect(ligne!.litigeDepuis).not.toBeNull();
      await avril(p, 9);
      await passage(J("04", "22"));
      await validee(p);
      expect((await laPrime(p)).montantHtCents).toBe(157_000);
      expect(await actions.ramenerAuNiveau(prime.id, "motif d'essai")).toMatchObject({ ok: true });
      expect(await totalDu(p)).toBe(1_700);
      await deuxPassages(p, 1_700);
    });
  });

  describe("argent 3 : complément du mois refusé par une personne", () => {
    rangerLesVentes();
    async function complementRefuse() {
      const p = await personne();
      await commande(p, 3, J("03", "10"), J("03", "20"));
      const prime = await marsValide(p, 130);
      await commande(p, 2, J("03", "25"), J("04", "10"));
      await passage(J("04", "21"), mensuel);
      const c = (await versements(p, mensuel)).at(-1)!;
      expect(c).toMatchObject({ palierRang: 2, montantHtCents: 34_000, statut: "a_valider" });
      return { p, prime, complement: c };
    }

    it("8 ventes ensuite : démarrage 1 570, total 1 700", async () => {
      const { p, prime, complement } = await complementRefuse();
      await commande(p, 8, J("04", "10"), J("04", "18"));
      await passage(J("04", "22"));
      expect((await laPrime(p)).montantHtCents).toBe(123_000);
      expect(await actions.refuserPrime(prime.id, "motif d'essai", complement.id)).toMatchObject({
        ok: true,
      });
      await passage(J("04", "22"));
      await validee(p);
      expect(await totalDu(p)).toBe(1_700);
      await deuxPassages(p, 1_700);
    });

    it("un niveau plus haut du mois reste payable : lui compte en entier", async () => {
      const { p, prime, complement } = await complementRefuse();
      await actions.refuserPrime(prime.id, "motif d'essai", complement.id);
      await commande(p, 7, J("03", "28"), J("04", "18"));
      await passage(J("04", "22"), mensuel);
      expect((await versements(p, mensuel)).at(-1)).toMatchObject({
        palierRang: 3,
        montantHtCents: 157_000,
      });
      await passage(J("04", "22"));
      expect((await laPrime(p)).montantHtCents).toBe(44_000);
    });
  });

  describe("argent 4 : autres sommes du mois que la personne ne touchera pas", () => {
    rangerLesVentes();
    it("corrigée à 300 puis refusée par le constat (tout remboursé) : démarrage 1 700", async () => {
      const p = await personne();
      const mars = await commandes(p, 5, J("03", "10"), J("03", "20"));
      await passage(J("04", "20"), mensuel);
      const prime = await laPrime(p, mensuel);
      expect(
        await actions.corrigerMontantPrime(prime.id, 30_000, "erreur_calcul", "motif d'essai"),
      ).toMatchObject({ ok: true });
      for (const c of mars) await rembourser(p, c);
      await passage(J("04", "21"), mensuel);
      expect(await laPrime(p, mensuel)).toMatchObject({ statut: "refusee", decideePar: null });
      await commande(p, 12, J("04", "10"), J("04", "18"));
      await passage(J("04", "22"));
      await validee(p);
      expect(await totalDu(p)).toBe(1_700);
      await deuxPassages(p, 1_700);
    });

    it("créée à la main et validée à 130, 2 ventes de plus : aucun complément, total 1 700", async () => {
      const p = await personne();
      const pieces = [(await commande(p, 3, J("03", "10"), J("03", "20"))).facture.numero];
      expect(await actions.creerPrimeManuelle(mensuel, p.id, pieces, "motif d'essai")).toEqual({
        ok: true,
      });
      await validee(p, mensuel);
      await commande(p, 2, J("03", "25"), J("04", "10"));
      await commande(p, 8, J("04", "10"), J("04", "18"));
      await passage(J("04", "22"), mensuel);
      expect(await lignesDe(p, mensuel)).toEqual([[1, 130, "validee"]]);
      await passage(J("04", "22"));
      await validee(p);
      expect(await totalDu(p)).toBe(1_700);
      await deuxPassages(p, 1_700);
    });

    it("commission de mars annulée à la main : rien à déduire, total 1 700", async () => {
      const p = await personne();
      await commande(p, 5, J("03", "10"), J("03", "20"));
      await marsValide(p, 470);
      await prisma.commissionApporteur.updateMany({
        where: { apporteurId: p.id, palier: `challenge:${mensuel}` },
        data: { statut: "annulee" },
      });
      await commande(p, 7, J("04", "10"), J("04", "18"));
      await passage(J("04", "22"));
      await validee(p);
      expect(await totalDu(p)).toBe(1_700);
      await deuxPassages(p, 1_700);
    });

    it("niveau du mois atteint après la fin du contrat : il ne se déduit pas", async () => {
      const p = await personne();
      await commande(p, 8, J("03", "10"), J("03", "20"));
      await commande(p, 4, J("03", "25"), J("03", "28"));
      await prisma.apporteurReseau.update({
        where: { id: p.id },
        data: { resilieAt: D(J("03", "20")) },
      });
      await passage(J("04", "20"), mensuel);
      const mars = await laPrime(p, mensuel);
      expect(await actions.validerPrime(mars.id, true)).toMatchObject({ ok: true });
      expect((await laPrime(p, mensuel)).montantHtCents).toBe(47_000);
      await passage(J("04", "20"));
      // Niveau à 8 (900) moins 470 : 430, moins que le niveau à 4 (440), qui reste.
      expect(await lireJ(p)).toBe(470);
    });
  });
  const lireJ = async (p: Personne) => {
    const r = await (
      await import("@/features/apporteurs-reseau/challenge-prime-comprise")
    ).lirePrimeCompriseDe({
      challenge: await prisma.challengeApporteur.findUniqueOrThrow({ where: { id: demarrage } }),
      apporteurId: p.id,
      aujourdhui: J("04", "20"),
      recompter: constat.recompterPrime,
    });
    return r.etat === "lue" ? r.primeHtCents / 100 : r.etat;
  };

  it("deux validations de la même prime, vraiment en même temps : une seule passe", async () => {
    const p = await personne();
    await commande(p, 5, J("03", "10"), J("03", "20"));
    await commande(p, 7, J("04", "05"), J("04", "12"));
    await marsValide(p, 470);
    await passage(J("04", "20"));
    const prime = await laPrime(p);
    let liberer = () => {};
    let pris = () => {};
    const tenu = new Promise<void>((r) => (pris = r));
    const fin = new Promise<void>((r) => (liberer = r));
    const verrou = prisma.$transaction(
      async (tx) => {
        await constat.verrouDesVentes(tx, p.id);
        pris();
        await fin;
      },
      { timeout: 60_000 },
    );
    await tenu;
    const clics = [1, 2].map(() => actions.validerPrime(prime.id, true));
    // Deux connexions de la base attendent un verrou au même instant.
    await vi.waitFor(
      async () => {
        const [n] = await prisma.$queryRaw<Array<{ n: bigint }>>`
          SELECT count(DISTINCT pid) AS n FROM pg_locks
          WHERE NOT granted AND locktype = 'advisory'
            AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`;
        expect(Number(n!.n)).toBe(2);
      },
      { timeout: 4_000, interval: 50 },
    );
    liberer();
    await verrou;
    const r = await Promise.all(clics);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(r.find((x) => !x.ok)).toMatchObject({ code: "deja_decidee" });
    expect(await lignesDe(p)).toEqual([[6, 1_230, "validee"]]);
    expect(await totalDu(p)).toBe(1_700);
  });

  it.each([
    [3, 5, 130, 900],
    [5, 7, 470, 1_700],
    [12, 0, 1_700, 1_700],
  ])("sans les phrases, %i en mars et %i après : %i et %i, comme avant", async (m, a, j, dem) => {
    await avecReglement(SANS_PHRASES, async () => {
      const p = await personne();
      await commande(p, m, J("03", "10"), J("03", "20"));
      if (a) await commande(p, a, J("04", "05"), J("04", "12"));
      await marsValide(p, j);
      await passage(J("04", "20"));
      await validee(p);
      expect((await laPrime(p)).montantHtCents).toBe(dem * 100);
      await deuxPassages(p, j + dem);
      expect(h.alertes.filter((x) => x.code.includes("comprise"))).toEqual([]);
    });
  });

  it("sans les phrases : niveaux publiés, date du règlement, aucune alerte", async () => {
    const id = await creerChallenge({
      niveau: "demarrage",
      debut: J("03", "01"),
      fin: J("06", "30"),
      paiement: J("07", "31"),
      niveaux: DEMARRAGE,
      reglement: SANS_PHRASES,
    });
    await prisma.challengeApporteur.update({
      where: { id: demarrage },
      data: { statut: "brouillon" },
    });
    try {
      const p = await personne();
      await commande(p, 4, J("03", "10"), J("03", "20"));
      await commande(p, 1, J("03", "25"), null);
      await commande(p, 8, J("04", "05"), J("04", "12"));
      await passage(J("04", "20"), id);
      const prime = await laPrime(p, id);
      expect(prime).toMatchObject({ palierRang: 6, montantHtCents: 170_000 });
      expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
      expect(h.alertes.filter((a) => a.code.includes("comprise"))).toEqual([]);
      const [e] = await echeance.echeancesPrimes(
        [{ activite: "prime_challenge", factureId: prime.id }],
        D(J("04", "20")),
      );
      expect(e!.promise?.toISOString().slice(0, 10)).toBe(J("04", "10"));
    } finally {
      await prisma.challengeApporteur.update({ where: { id }, data: { statut: "brouillon" } });
      await prisma.challengeApporteur.update({
        where: { id: demarrage },
        data: { statut: "publie" },
      });
    }
  });

  it("illisible : rien au-dessus de la version 1, une alerte par jour, les premiers niveaux continuent", async () => {
    const id = await creerChallenge({
      niveau: "demarrage",
      debut: J("03", "01"),
      fin: J("06", "30"),
      paiement: J("07", "31"),
      niveaux: DEMARRAGE,
      version1: DEMARRAGE.slice(0, 4),
      reglement: `Règlement. ${PHRASE_1} ${PAIEMENT}`,
    });
    await prisma.challengeApporteur.update({
      where: { id: demarrage },
      data: { statut: "brouillon" },
    });
    try {
      const p = await personne();
      await commande(p, 2, J("04", "05"), J("04", "12"));
      await passage(J("04", "20"), id);
      expect((await laPrime(p, id)).montantHtCents).toBe(22_000);
      await commande(p, 11, J("04", "06"), J("04", "13"));
      await passage(J("04", "20"), id);
      expect(await laPrime(p, id)).toMatchObject({ palierRang: 4, montantHtCents: 44_000 });
      expect(alertesDe("challenge_prime_comprise_illisible", id).size).toBe(1);
      await passage(J("04", "21"), id);
      expect(alertesDe("challenge_prime_comprise_illisible", id).size).toBe(2);
      const prime = await laPrime(p, id);
      expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
    } finally {
      await prisma.challengeApporteur.update({ where: { id }, data: { statut: "brouillon" } });
      await prisma.challengeApporteur.update({
        where: { id: demarrage },
        data: { statut: "publie" },
      });
    }
  });

  // En dernier : son passage crée aussi des primes aux personnes des autres essais.
  it("deux comptes différents dans un même passage : deux lectures des niveaux", async () => {
    const id = await creerChallenge({
      niveau: "demarrage",
      debut: J("03", "01"),
      fin: J("06", "30"),
      paiement: J("07", "31"),
      niveaux: DEMARRAGE,
      reglement: `${REGLEMENT} Le contrat doit être en cours le jour où le client signe la commande.`,
    });
    await prisma.challengeApporteur.update({
      where: { id: demarrage },
      data: { statut: "brouillon" },
    });
    try {
      const p = await personne();
      await commande(p, 2, J("04", "05"), J("04", "12"));
      await passage(J("04", "20"), id);
      const prime = await laPrime(p, id);
      expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
      // Le contrat prend fin, puis de nouvelles ventes sont commandées.
      await prisma.apporteurReseau.update({
        where: { id: p.id },
        data: { resilieAt: D(J("04", "30")) },
      });
      await commande(p, 3, J("05", "10"), J("05", "20"));
      ilEst(J("07", "05"));
      h.lectures.length = 0;
      await constat.constaterChallenges(D(J("07", "05"), "09:00"), { challengeId: id });
      // Toutes les ventes pour le constat, celles sous contrat pour la prime déjà validée.
      expect(h.lectures.filter((l) => l.apporteurId === p.id).map((l) => l.nbJournees)).toEqual([
        5, 2,
      ]);
      expect(await lignesDe(p, id)).toEqual([[2, 220, "validee"]]);
    } finally {
      await prisma.challengeApporteur.update({ where: { id }, data: { statut: "brouillon" } });
      await prisma.challengeApporteur.update({
        where: { id: demarrage },
        data: { statut: "publie" },
      });
    }
  });
});
