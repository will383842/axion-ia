/**
 * Challenges réservés à ceux qui ont fini « Premiers pas » (lot 6b), contre un vrai Postgres, base jetable
 * NEUVE. Montants, dates et personnes INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/challenge-reserve-postgres.spec.ts
 */
import { randomInt, randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  alertes: [] as Array<{ code: string; jobId: string; cibleId: string }>,
  admin: "7a1c2e90-4a4a-4b7e-9c31-0f6a1b2c3d4e",
  envois: [] as Array<{ entityId?: string; payload: Record<string, unknown> }>,
  /** Avenant refusé : ces personnes ne sont pas couvertes par les primes. */
  sansAvenant: new Set<string>(),
}));
vi.mock("@/features/apporteurs-reseau/envois", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/envois")>()),
  envoyer: async (e: (typeof h.envois)[number]) => {
    h.envois.push(e);
    return "envoye";
  },
}));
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
  apporteursCouvertsParLesPrimes: async (l: Array<{ id: string }>) =>
    new Set(l.map((a) => a.id).filter((id) => !h.sansAvenant.has(id))),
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

import { genererReglement } from "@/features/apporteurs-reseau/challenge-reglement-genere";
import { empreinteChallenge } from "@/features/apporteurs-reseau/challenge-regles";

const D = (j: string, heure = "10:00") => new Date(`${j}T${heure}:00.000Z`);
const jourDe = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

type Niveaux = ReadonlyArray<readonly [number, number]>;
const DEMARRAGE: Niveaux = [
  [1, 110],
  [2, 220],
  [3, 330],
  [4, 440],
];
const NIVEAUX_A: Niveaux = [
  [1, 70],
  [3, 290],
  [5, 610],
];
const NIVEAUX_B: Niveaux = [60, 130, 190, 260, 320, 390, 450, 520, 580, 650].map(
  (euros, i) => [i + 1, euros] as const,
);
const paliersDe = (l: Niveaux) =>
  l.map(([seuil, euros], i) => ({ marche: i + 1, seuil, montantHtCents: euros * 100 }));
const marchesDe = (l: Niveaux) =>
  l.map(([seuil, euros]) => ({
    seuil,
    montantHtCents: euros * 100,
    typeRecompense: "argent" as const,
    libelleRecompense: null,
  }));

describe.skipIf(!jetable)("challenges réservés à ceux qui ont fini « Premiers pas »", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let constat: typeof import("@/features/apporteurs-reseau/challenge-constat");
  let etapes: typeof import("@/features/apporteurs-reseau/challenge-premiers-pas");
  let actions: typeof import("@/features/apporteurs-reseau/actions-primes-console");
  let donnees: typeof import("@/features/apporteurs-reseau/challenge-donnees");
  let periodes: typeof import("@/features/apporteurs-reseau/challenge-periode-personne");
  let demarrage = "";
  let a = "";
  let b = "";

  async function creerDemarrage(): Promise<string> {
    const id = randomUUID();
    const regle = {
      titre: "Premiers pas d'essai",
      debutLe: "2031-03-01",
      finLe: "2032-04-30",
      paiementJusquAu: "2032-06-30",
      produit: "journee-ia" as const,
      critere: "facturees_dans_la_periode" as const,
      seuil: 1,
      primeHtCents: 11_000,
      reglement: "Règlement d'essai.",
    };
    await prisma.challengeApporteur.create({
      data: {
        ...regle,
        id,
        debutLe: D(regle.debutLe, "00:00"),
        finLe: D(regle.finLe, "00:00"),
        paiementJusquAu: D(regle.paiementJusquAu, "00:00"),
        reglementSha256: empreinteChallenge(regle, paliersDe(DEMARRAGE)),
        niveau: "demarrage",
        version: 1,
        dureeIndividuelleJours: 100,
        departAuPlusTotLe: D("2031-03-01", "00:00"),
        entrantsJusquAu: D("2031-12-31", "00:00"),
        statut: "publie",
        publieAt: D("2031-02-20"),
      },
    });
    await paliers(id, DEMARRAGE);
    return id;
  }

  const paliers = (challengeId: string, liste: Niveaux) =>
    prisma.challengePalier.createMany({
      data: paliersDe(liste).map((p) => ({
        challengeId,
        versionReglement: 1,
        rang: p.marche,
        seuilJournees: p.seuil,
        montantHtCents: p.montantHtCents,
        libelle: `Palier ${p.marche}`,
      })),
    });

  const reglementReserve = (debutLe: string, finLe: string, paiement: string, niveaux: Niveaux) =>
    genererReglement({
      debutLe,
      finLe,
      paiementJusquAu: paiement,
      marches: marchesDe(niveaux),
      prixNetMinimumCents: null,
      carenceJours: null,
      reserve: { dureeJours: 100, departLe: "2031-03-01" },
    });

  /** Un réservé en brouillon, puis publié par la vraie publication. */
  async function brouillon(o: {
    niveau: string;
    debut: string;
    fin: string;
    paiement: string;
    niveaux: Niveaux;
    reserveApresId?: string | null;
    reglement?: string;
  }) {
    const id = randomUUID();
    await prisma.challengeApporteur.create({
      data: {
        id,
        titre: `Réservé d'essai ${o.debut}`,
        debutLe: D(o.debut, "00:00"),
        finLe: D(o.fin, "00:00"),
        paiementJusquAu: D(o.paiement, "00:00"),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        produitsEligibles: ["journee-ia"],
        seuil: o.niveaux[0]![0],
        primeHtCents: o.niveaux[0]![1] * 100,
        reglement: o.reglement ?? reglementReserve(o.debut, o.fin, o.paiement, o.niveaux),
        niveau: o.niveau,
        version: 1,
        statut: "brouillon",
        creePar: h.admin,
        reserveApresId: o.reserveApresId === undefined ? demarrage : o.reserveApresId,
      },
    });
    await paliers(id, o.niveaux);
    return id;
  }
  async function publier(id: string, aujourdhui: string) {
    const c = await prisma.challengeApporteur.findUniqueOrThrow({ where: { id } });
    return donnees.publierChallenge(id, h.admin, c.majAt.toISOString(), {
      aujourdhui,
      confirmeDejaCommence: false,
    });
  }

  async function personne(signeLe: string) {
    const id = randomUUID();
    const clientId = randomUUID();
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
        signeParSocieteAt: D(signeLe),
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
        recueAt: D("2030-10-01"),
        statut: "confirmee",
        confirmeeAt: D("2030-10-02"),
        protegeeJusquAt: D("2033-12-31"),
      },
    });
    return { id, clientId };
  }
  type Personne = Awaited<ReturnType<typeof personne>>;

  /** Une commande de `journees` Journées, en une ou deux factures (acompte puis solde). */
  async function commande(
    p: Personne,
    journees: number,
    factureeLe: string,
    payeeLe: string | null,
    solde?: { factureeLe: string; payeeLe: string },
  ) {
    const ht = 100_000 * journees;
    const lignes = [
      {
        offreCode: "journee-ia",
        designation: "Journée IA",
        quantite: journees,
        prixUnitaireHtCents: 100_000,
      },
    ];
    const devis = await prisma.devis.create({
      data: {
        numero: `ESSAI-D-${randomUUID().slice(0, 18)}`,
        clientId: p.clientId,
        lignes,
        montantTotalHtCents: ht,
        mentionTva: "TVA 20 %",
        dateValidite: D("2033-12-31"),
        journeeIa: true,
      },
    });
    const facturer = (le: string, paye: string | null, montant: number) =>
      prisma.factureFormation.create({
        data: {
          numero: `ESSAI-F-${randomUUID().slice(0, 18)}`,
          clientId: p.clientId,
          devisId: devis.id,
          lignes,
          montantHtCents: montant,
          statut: paye ? "payee" : "emise",
          emiseAt: D(le),
          paidAt: paye ? D(paye) : null,
          activite: "audit",
          destinataire: "entreprise",
          destinataireNom: "Société d'essai",
          montantTvaCents: montant / 5,
          montantTtcCents: montant + montant / 5,
          tvaExoneree: false,
          regimeTva: "assujetti",
        },
      });
    const factures = solde
      ? [
          await facturer(factureeLe, payeeLe, ht / 2),
          await facturer(solde.factureeLe, solde.payeeLe, ht / 2),
        ]
      : [await facturer(factureeLe, payeeLe, ht)];
    if (payeeLe)
      for (const f of factures)
        await prisma.commissionApporteur.create({
          data: {
            apporteurId: p.id,
            factureId: f.id,
            activite: "formation",
            factureHtCents: f.montantHtCents,
            montantCents: 1_000,
            statut: "due",
          },
        });
    return { facture: factures[0]!, lignes, ht };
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
        emiseAt: D("2031-07-02"),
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

  const ilEst = (jour: string) => vi.setSystemTime(D(jour, "09:00"));
  async function passage(jour: string) {
    ilEst(jour);
    await constat.constaterChallenges(D(jour, "09:00"));
    await etapes.etapeConstatFranchissement(D(jour, "09:00"));
  }
  const primeDe = (p: Personne, challengeId: string) =>
    prisma.challengePrime.findFirst({ where: { challengeId, apporteurId: p.id } });
  const euros = async (p: Personne, challengeId: string) =>
    ((await primeDe(p, challengeId))?.montantHtCents ?? 0) / 100;

  beforeAll(async () => {
    for (const n of ["CONSOLE", "PRIMES", "PALIERS", "ESPACE"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    vi.useFakeTimers({ toFake: ["Date"] });
    ilEst("2031-02-25");
    ({ prisma } = await import("@/lib/prisma"));
    constat = await import("@/features/apporteurs-reseau/challenge-constat");
    etapes = await import("@/features/apporteurs-reseau/challenge-premiers-pas");
    actions = await import("@/features/apporteurs-reseau/actions-primes-console");
    donnees = await import("@/features/apporteurs-reseau/challenge-donnees");
    periodes = await import("@/features/apporteurs-reseau/challenge-periode-personne");
    await prisma.adminUser.upsert({
      where: { id: h.admin },
      create: {
        id: h.admin,
        email: "essai-reserve@exemple.invalid",
        passwordHash: "x",
        name: "Essai",
        role: "super_admin",
      },
      update: {},
    });
    demarrage = await creerDemarrage();
    a = await brouillon({
      niveau: "mensuel",
      debut: "2031-06-01",
      fin: "2031-06-30",
      paiement: "2031-08-14",
      niveaux: NIVEAUX_A,
    });
    b = await brouillon({
      niveau: "temps_fort",
      debut: "2031-07-01",
      fin: "2031-08-31",
      paiement: "2031-10-15",
      niveaux: NIVEAUX_B,
    });
    expect(await publier(a, "2031-05-01")).toEqual({ ok: true });
    expect(await publier(b, "2031-05-01")).toEqual({ ok: true });
  });
  beforeEach(() => {
    h.alertes.length = 0;
  });
  afterAll(async () => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    await prisma.$disconnect();
  });

  type Vente = [number, string, string | null, { factureeLe: string; payeeLe: string }?];
  const PASSAGES = [
    "2031-06-21",
    "2031-07-05",
    "2031-08-16",
    "2031-09-01",
    "2031-10-05",
    "2031-10-16",
    "2031-11-15",
  ];
  const AVANT = "2030-11-15";
  const EXEMPLES: Array<[string, string, Vente[], number, number, number]> = [
    ["1 le 09/06", AVANT, [[1, "2031-06-09", "2031-06-09"]], 110, 0, 0],
    ["1 le 10/06", AVANT, [[1, "2031-06-10", "2031-06-10"]], 0, 70, 0],
    [
      "signé le 12/03",
      "2031-03-12",
      [
        [2, "2031-06-15", "2031-06-15"],
        [3, "2031-06-25", "2031-06-25"],
      ],
      220,
      290,
      0,
    ],
    ["signé le 20/04, 5 en juin", "2031-04-20", [[5, "2031-06-15", "2031-06-15"]], 440, 0, 0],
    [
      "signé le 20/04, 29/07 et 30/07",
      "2031-04-20",
      [
        [1, "2031-07-29", "2031-07-29"],
        [1, "2031-07-30", "2031-07-30"],
      ],
      110,
      0,
      60,
    ],
    [
      "2 en juillet, 3 en août",
      AVANT,
      [
        [2, "2031-07-10", "2031-07-12"],
        [3, "2031-08-10", "2031-08-12"],
      ],
      0,
      0,
      320,
    ],
    ["signé le 30/09", "2031-09-30", [[2, "2031-10-10", "2031-10-12"]], 220, 0, 0],
    [
      "première facture le 09/06, solde payé le 12/06",
      AVANT,
      [[1, "2031-06-09", "2031-06-09", { factureeLe: "2031-06-11", payeeLe: "2031-06-12" }]],
      110,
      0,
      0,
    ],
    ["facture du 30/06 payée le 14/08", AVANT, [[1, "2031-06-30", "2031-08-14"]], 0, 70, 0],
    ["la même payée le 15/08", AVANT, [[1, "2031-06-30", "2031-08-15"]], 0, 0, 0],
  ];

  it.each(EXEMPLES)("%s", async (_nom, signe, ventes, dem, dansA, dansB) => {
    const p = await personne(signe);
    for (const [n, le, paye, solde] of ventes) await commande(p, n, le, paye, solde);
    for (const jour of PASSAGES) await passage(jour);
    expect([await euros(p, demarrage), await euros(p, a), await euros(p, b)]).toEqual([
      dem,
      dansA,
      dansB,
    ]);
  });

  it("3 en juin, la 3e payée le 20/06 : à valider au passage suivant, sans attendre juillet", async () => {
    const p = await personne(AVANT);
    await commande(p, 1, "2031-06-12", "2031-06-13");
    await commande(p, 1, "2031-06-14", "2031-06-15");
    await commande(p, 1, "2031-06-16", "2031-06-20");
    await passage("2031-06-21");
    expect(await primeDe(p, a)).toMatchObject({ statut: "a_valider", montantHtCents: 29_000 });
  });

  it("même personne, même date : même droit et mêmes dates chez tous les lecteurs", async () => {
    const simulation = await import("@/features/apporteurs-reseau/challenge-simulation");
    const avancement = await import("@/features/apporteurs-reseau/challenge-avancement");
    const pourquoi = await import("@/features/apporteurs-reseau/challenge-pourquoi");
    const p = await personne("2031-03-12");
    await commande(p, 2, "2031-06-15", "2031-06-15");
    await commande(p, 3, "2031-06-25", "2031-06-25");
    await passage("2031-07-05");
    const periode = await periodes.periodeDeLaPersonne(a, p.id);
    expect(periode).toEqual({
      debutLe: "2031-06-21",
      finLe: "2031-06-30",
      paiementJusquAu: "2031-08-14",
    });
    // Constat.
    const prime = (await primeDe(p, a))!;
    expect([jourDe(prime.fenetreDebutLe), jourDe(prime.fenetreFinLe), prime.nbJournees]).toEqual([
      periode!.debutLe,
      periode!.finLe,
      3,
    ]);
    // Simulation.
    const s = await simulation.simulerChallenge(a, D("2031-07-05"));
    if (!s.ok) throw new Error(s.code);
    expect(s.lignes.find((l) => l.apporteurId === p.id)).toMatchObject({
      nbJournees: 3,
      montantHtCents: 29_000,
    });
    // Avancement.
    const v = await avancement.avancementChallenge(p.id, a, D("2031-07-05"));
    if (v.etat !== "ok") throw new Error(v.etat);
    expect(v.ligne.periode).toMatchObject({ debutLe: periode!.debutLe, finLe: periode!.finLe });
    expect(v.ligne.releve.nombre).toBe(3);
    // « Pourquoi ce montant ? ».
    const x = await pourquoi.expliquerPrime(prime.id);
    if (!x.ok) throw new Error(x.code);
    expect(x.explication.comparaison).toMatchObject({ nbJourneesAujourdhui: 3, ecart: false });
    // Validation.
    expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });

    // Sans droit : signé trop tard pour juin.
    const tard = await personne("2031-04-20");
    await commande(tard, 3, "2031-06-15", "2031-06-15");
    await passage("2031-07-05");
    expect(await periodes.periodeDeLaPersonne(a, tard.id)).toBeNull();
    expect(await primeDe(tard, a)).toBeNull();
    const s2 = await simulation.simulerChallenge(a, D("2031-07-05"));
    if (!s2.ok) throw new Error(s2.code);
    expect(s2.lignes.some((l) => l.apporteurId === tard.id)).toBe(false);
    expect(await avancement.avancementChallenge(tard.id, a, D("2031-07-05"))).toEqual({
      etat: "absent",
    });
    // Pas même à la main.
    const f = await prisma.factureFormation.findFirstOrThrow({
      where: { clientId: tard.clientId },
    });
    expect(await actions.creerPrimeManuelle(a, tard.id, [f.numero], "motif d'essai")).toMatchObject(
      {
        ok: false,
      },
    );
  });

  it("une vente facturée avant l'entrée est dite « pendant Premiers pas », pas « hors période »", async () => {
    const pourquoi = await import("@/features/apporteurs-reseau/challenge-pourquoi");
    const p = await personne("2031-03-12");
    await commande(p, 2, "2031-06-15", "2031-06-15");
    await commande(p, 1, "2031-06-25", "2031-06-25");
    await passage("2031-07-05");
    const x = await pourquoi.expliquerPrime((await primeDe(p, a))!.id);
    if (!x.ok) throw new Error(x.code);
    expect(x.explication.comparaison!.ecartees.map((e) => [e.jourFacture, e.motif])).toEqual([
      ["2031-06-15", "pendant_premiers_pas"],
    ]);
  });

  it("une vente facturée avant le départ de « Premiers pas » reste « hors période »", async () => {
    const pourquoi = await import("@/features/apporteurs-reseau/challenge-pourquoi");
    const p = await personne(AVANT);
    await commande(p, 1, "2031-06-12", "2031-06-13");
    await passage("2031-06-21");
    const prime = (await primeDe(p, a))!;
    // Contresignature corrigée après coup : ses jours partent du 15/06, après les ventes du 06/06.
    await prisma.apporteurReseau.update({
      where: { id: p.id },
      data: { signeParSocieteAt: D("2031-06-15") },
    });
    await commande(p, 1, "2031-06-06", "2031-06-07");
    const x = await pourquoi.expliquerPrime(prime.id);
    if (!x.ok) throw new Error(x.code);
    expect(x.explication.comparaison!.ecartees.map((e) => [e.jourFacture, e.motif])).toEqual([
      ["2031-06-06", "hors_periode"],
    ]);
  });

  it("« État du programme » ne dit pas modifiés les niveaux d'un réservé publié", async () => {
    const etat = await import("@/features/apporteurs-reseau/challenge-etat-programme");
    const lu = await etat.lireEtatProgramme(D("2031-06-22"));
    expect(lu.conditions.find((c) => c.cle === "niveaux")).toMatchObject({ etat: "ok" });
  });

  it("à la main : seulement des pièces facturées dans sa période", async () => {
    const p = await personne("2031-03-12");
    const avant = await commande(p, 3, "2031-06-15", "2031-06-15");
    const dedans = await commande(p, 1, "2031-06-25", "2031-06-25");
    ilEst("2031-07-05");
    expect(
      await actions.creerPrimeManuelle(a, p.id, [avant.facture.numero], "motif d'essai"),
    ).toMatchObject({ ok: false, code: "pieces" });
    expect(
      await actions.creerPrimeManuelle(a, p.id, [dedans.facture.numero], "motif d'essai"),
    ).toEqual({ ok: true });
    expect(await primeDe(p, a)).toMatchObject({ montantHtCents: 7_000, nbJournees: 1 });
  });

  it("dix niveaux : des compléments exacts, et un second passage ne paie rien de plus", async () => {
    const p = await personne(AVANT);
    let total = 0;
    for (const [i, [, cible]] of NIVEAUX_B.entries()) {
      const jour = `2031-07-${String(i + 2).padStart(2, "0")}`;
      await commande(p, 1, jour, jour);
      await passage(jour);
      const prime = (await primeDe(p, b))!;
      expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
      await passage(jour);
      const versements = await prisma.challengePrimeVersement.findMany({
        where: { primeId: prime.id, statut: "validee" },
      });
      total = versements.reduce((n, v) => n + v.montantHtCents, 0) / 100;
      expect(total).toBe(cible);
    }
    const lignes = () =>
      prisma.commissionApporteur.findMany({
        where: { apporteurId: p.id, activite: "prime_challenge" },
      });
    const avant = await lignes();
    await passage("2031-07-20");
    await passage("2031-07-20");
    expect(await lignes()).toHaveLength(avant.length);
    expect(avant.reduce((n, l) => n + (l.montantCents ?? 0), 0)).toBe(65_000);
  });

  it("remboursement avant le virement : à reprendre ; après : la somme virée reste acquise, rien de plus", async () => {
    for (const viree of [false, true]) {
      const p = await personne(AVANT);
      const c = await commande(p, 1, "2031-06-12", "2031-06-13");
      await passage("2031-06-21");
      const prime = (await primeDe(p, a))!;
      expect(await actions.validerPrime(prime.id, true)).toEqual({ ok: true });
      if (viree)
        await prisma.commissionApporteur.updateMany({
          where: { apporteurId: p.id, activite: "prime_challenge" },
          data: { statut: "versee", verseeAt: D("2031-06-25") },
        });
      await rembourser(p, c);
      await passage("2031-07-05");
      // Déjà virée : la somme reste acquise (règlement), la prime reste « validée ».
      expect(await primeDe(p, a)).toMatchObject({
        statut: viree ? "validee" : "a_reprendre",
        montantHtCents: 7_000,
      });
      const lignes = await prisma.commissionApporteur.findMany({
        where: { apporteurId: p.id, activite: "prime_challenge" },
      });
      expect(lignes.map((l) => l.montantCents)).toEqual([7_000]);
    }
    const q = await personne(AVANT);
    const c = await commande(q, 1, "2031-06-12", "2031-06-13");
    await passage("2031-06-21");
    await rembourser(q, c);
    await passage("2031-07-05");
    expect(await primeDe(q, a)).toMatchObject({ statut: "refusee" });
  });

  it("« Améliorer pour tous » sur un réservé : le constat continue", async () => {
    ilEst("2031-06-05");
    expect(
      await actions.appliquerAmelioration(
        a,
        {
          paliers: [...paliersDe(NIVEAUX_A), { seuil: 7, montantHtCents: 90_000 }],
          complement: "Un niveau est ajouté en haut : à partir de 7 Journées : 900 € HT en tout.",
          entrantsDepuis: null,
          entrantsJusquAu: null,
        },
        "un niveau de plus",
      ),
    ).toEqual({ ok: true });
    const p = await personne(AVANT);
    await commande(p, 7, "2031-06-12", "2031-06-13");
    await passage("2031-06-21");
    expect(await primeDe(p, a)).toMatchObject({ statut: "a_valider", montantHtCents: 90_000 });
    expect(h.alertes.filter((x) => x.code === "challenge_reserve_reference")).toEqual([]);
  });

  it("référence absente : aucune prime, une alerte ; la publication est refusée", async () => {
    const p = await personne(AVANT);
    await commande(p, 1, "2031-06-12", "2031-06-13");
    await prisma.challengeApporteur.update({
      where: { id: demarrage },
      data: { statut: "brouillon", publieAt: null },
    });
    try {
      await passage("2031-06-21");
      await passage("2031-06-22");
      expect(await primeDe(p, a)).toBeNull();
      const surA = h.alertes.filter(
        (x) => x.code === "challenge_reserve_reference" && x.cibleId === a,
      );
      expect(new Set(surA.map((x) => x.jobId)).size).toBe(1);
      expect(await periodes.periodeDeLaPersonne(a, p.id)).toBeNull();
      const autre = await brouillon({
        niveau: "mensuel",
        debut: "2031-12-01",
        fin: "2031-12-31",
        paiement: "2032-02-14",
        niveaux: NIVEAUX_A,
      });
      expect(await publier(autre, "2031-06-22")).toMatchObject({
        code: "reserve_reference_absente",
      });
    } finally {
      await prisma.challengeApporteur.update({
        where: { id: demarrage },
        data: { statut: "publie", publieAt: D("2031-02-20") },
      });
    }
  });

  it("publication : chaque refus", async () => {
    const o = {
      niveau: "mensuel",
      debut: "2031-11-01",
      fin: "2031-11-30",
      paiement: "2032-01-14",
      niveaux: NIVEAUX_A,
    };
    const bon = reglementReserve(o.debut, o.fin, o.paiement, o.niveaux);
    const refus = async (
      change: Partial<Parameters<typeof brouillon>[0]>,
      code: string,
    ): Promise<void> => {
      const id = await brouillon({ ...o, ...change });
      expect(await publier(id, "2031-06-22")).toMatchObject({ ok: false, code });
    };
    await refus({ reserveApresId: null }, "reserve_phrase_sans_case");
    await refus(
      { reglement: bon.replaceAll("Premiers pas", "démarrage") },
      "reserve_phrase_manquante",
    );
    await refus(
      { reglement: bon.replaceAll("100 jours", "90 jours") },
      "reserve_reference_differente",
    );
    await refus(
      { reglement: bon.replace("1er mars 2031", "2 mars 2031") },
      "reserve_reference_differente",
    );
    await refus(
      { reglement: `${bon}\n\nUne Journée peut compter dans plusieurs challenges.` },
      "reserve_cumul",
    );
    await refus({ niveau: "annuel" }, "reserve_type");
  });

  it("la case est gardée à la copie, à l'export, à l'import et au remplacement", async () => {
    const duplication = await import("@/features/apporteurs-reseau/challenge-duplication");
    const imports = await import("@/features/apporteurs-reseau/challenge-import");
    ilEst("2031-06-22");
    // Copie d'un mois : juillet, où le démarrage est ouvert. Douze mois : il ne l'est plus.
    const lignes = await duplication.dupliquerChallenge(a, 3, h.admin);
    expect(lignes).toMatchObject([{ etat: "cree" }]);
    const copie = await prisma.challengeApporteur.findFirstOrThrow({
      where: { debutLe: D("2031-09-01", "00:00"), niveau: "mensuel" },
    });
    expect(copie.reserveApresId).toBe(demarrage);
    expect(copie.reglement).toContain("dont les 100 jours de Premiers pas sont terminés");
    expect(await duplication.dupliquerChallenge(a, 12, h.admin)).toMatchObject([
      { etat: "refuse" },
    ]);

    const fichier = JSON.parse(await duplication.exporterCalendrier()) as {
      challenges: Array<{ id: string; champs_import: Record<string, unknown> }>;
    };
    const fiche = fichier.challenges.find((f) => f.id === copie.id)!;
    expect(fiche.champs_import["reserve"]).toBe(true);
    await prisma.challengeApporteur.delete({ where: { id: copie.id } });
    expect(
      await imports.importerCalendrier(JSON.stringify({ challenges: [fiche] }), h.admin),
    ).toMatchObject({ ok: true, lignes: [{ etat: "cree" }] });
    const importe = await prisma.challengeApporteur.findFirstOrThrow({
      where: { debutLe: D("2031-09-01", "00:00"), niveau: "mensuel" },
    });
    expect(importe.reserveApresId).toBe(demarrage);
    // Hors des dates du démarrage : la ligne est refusée.
    const loin = {
      ...fiche,
      champs_import: {
        ...fiche.champs_import,
        debutLe: "2033-09-01",
        finLe: "2033-09-30",
        paiementJusquAu: "2033-11-13",
      },
    };
    expect(
      await imports.simulerImportCalendrier(JSON.stringify({ challenges: [loin] })),
    ).toMatchObject({ lignes: [{ etat: "refuse" }] });

    expect(await publier(importe.id, "2031-06-22")).toEqual({ ok: true });
    const publie = await prisma.challengeApporteur.findUniqueOrThrow({
      where: { id: importe.id },
    });
    const r = await donnees.remplacerChallenge(publie.id, h.admin, publie.majAt.toISOString());
    if (!r.ok || !r.nouveauId) throw new Error("remplacement refusé");
    const neuf = await prisma.challengeApporteur.findUniqueOrThrow({
      where: { id: r.nouveauId },
    });
    expect(neuf.reserveApresId).toBe(demarrage);
  });

  // ── Lot 7 : chacun ne voit et ne reçoit que les challenges où il a une période, avec SES dates. ──
  describe("espace, annonce et accord de cinq personnes", () => {
    type Cinq = Record<"ancienne" | "mars" | "avril" | "avenant" | "fini", string>;
    let qui: Cinq;
    const lire = () =>
      Promise.all([
        import("@/app/apporteur/dossier/[id]/[jeton]/_v10/challenge/lecture"),
        import("@/features/apporteurs-reseau/acceptation-reglement"),
        import("@/features/apporteurs-reseau/etape-annonce-challenge"),
      ]);
    let espace: typeof import("@/app/apporteur/dossier/[id]/[jeton]/_vues/VueChallenge");
    const annonceDeA = async () => {
      const c = await prisma.challengeApporteur.findUniqueOrThrow({ where: { id: a } });
      return { ...c, annonceDecideeAt: null };
    };

    beforeAll(async () => {
      espace = await import("@/app/apporteur/dossier/[id]/[jeton]/_vues/VueChallenge");
      // Les personnes des essais d'avant sortent de l'annonce : seules les cinq comptent ici.
      await prisma.apporteurReseau.updateMany({ data: { resilieAt: D("2031-01-01") } });
      qui = {
        ancienne: (await personne("2030-11-15")).id,
        mars: (await personne("2031-03-12")).id,
        avril: (await personne("2031-04-20")).id,
        avenant: (await personne("2030-11-16")).id,
        fini: (await personne("2030-11-17")).id,
      };
      h.sansAvenant.add(qui.avenant);
      // Le règlement de A demande un accord (seul ce texte compte ici).
      const c = await prisma.challengeApporteur.findUniqueOrThrow({ where: { id: a } });
      await prisma.challengeApporteur.update({
        where: { id: a },
        data: {
          acceptationRequise: true,
          accrocheEmail: "Un mot d'accroche.",
          reglement: `${c.reglement.replace(/(sans|aucune) inscription/gi, "sans formalité")}\n\nVous acceptez ce règlement dans votre espace avant le versement.`,
        },
      });
      vi.stubEnv("APPORTEUR_CHALLENGES_ANNONCE_ENABLED", "true");
    });

    const encart = async (id: string | null) => {
      const e = await donnees.lireEncartChallenge("2031-06-15", id);
      return e ? [e, ...(e.autres ?? [])].map((v) => [v.id, v.debutLe, v.finLe]) : [];
    };
    const aVenir = async (id: string | null) => {
      const e = await donnees.lireAnnonceChallenge("2031-06-15", id);
      return e ? [e, ...(e.suivants ?? [])].map((v) => [v.id, v.debutLe]) : [];
    };

    it("le 15/06 : encart, « à venir », accueil et suite de Premiers pas, chacun ses dates", async () => {
      ilEst("2031-06-15");
      const [lecture] = await lire();
      expect(await encart(qui.ancienne)).toEqual([[a, "2031-06-10", "2031-06-30"]]);
      expect(await aVenir(qui.ancienne)).toEqual([]);
      expect(await encart(qui.mars)).toEqual([]);
      expect(await aVenir(qui.mars)).toEqual([[a, "2031-06-21"]]);
      expect(await encart(qui.avril)).toEqual([]);
      expect(await aVenir(qui.avril)).toEqual([]);
      expect(await encart(qui.avenant)).toEqual([[a, "2031-06-10", "2031-06-30"]]);
      // Sans identifiant : aucun réservé.
      expect(await encart(null)).toEqual([]);
      expect(await aVenir(null)).toEqual([]);

      const cartes = async (id: string) =>
        (await lecture.lireVosChallenges(id, D("2031-06-15")))!.map((c) => [
          c.genre === "premiers_pas" ? "premiers pas" : c.vue.id,
          c.moment,
          c.genre === "premiers_pas" ? null : c.vue.debutLe,
        ]);
      expect(await cartes(qui.mars)).toEqual([
        ["premiers pas", "en_cours", null],
        [a, "a_venir", "2031-06-21"],
      ]);
      expect(await cartes(qui.avril)).toEqual([["premiers pas", "en_cours", null]]);
      expect((await cartes(qui.ancienne)).filter((c) => c[0] === a)).toEqual([
        [a, "en_cours", "2031-06-10"],
      ]);

      const suite = (id: string) => espace.lireSuiteDePremiersPas(id, D("2031-06-15"));
      expect(await suite(qui.ancienne)).toMatchObject({
        phrases: ["Premiers pas est terminé. Vous gardez les primes déjà gagnées."],
        nouveaux: [{ id: a, debutLe: "2031-06-10", finLe: "2031-06-30" }],
      });
      expect(await suite(qui.mars)).toEqual({
        phrases: [
          "Votre prochain challenge s'ouvre le 21 juin 2031.",
          "Les autres challenges commencent après vos 100 jours.",
        ],
        nouveaux: [],
      });
      expect((await suite(qui.avril))!.phrases[0]).toBe(
        "Votre prochain challenge s'ouvre le 30 juillet 2031.",
      );
      // Entre deux : Premiers pas fini, rien d'ouvert.
      expect(await espace.lireSuiteDePremiersPas(qui.ancienne, D("2031-09-15"))).toMatchObject({
        aucun: true,
        nouveaux: [],
      });
    });

    it("débutant : aucun montant d'un réservé, dans l'espace, l'e-mail de contrat ni les pièces", async () => {
      ilEst("2031-06-15");
      const [lecture, accord] = await lire();
      const vu = JSON.stringify([
        await donnees.lireEncartChallenge("2031-06-15", qui.avril),
        await donnees.lireAnnonceChallenge("2031-06-15", qui.avril),
        await lecture.lireVosChallenges(qui.avril, D("2031-06-15")),
        await espace.lireSuiteDePremiersPas(qui.avril, D("2031-06-15")),
        await accord.reglementsAAccepter(qui.avril, "2031-06-15"),
        await donnees.listerReglementsPasses("2031-07-05", qui.avril),
        await donnees.lireChallengeDuMois("2031-06-15"),
        // La pièce jointe après l'échange lit ceci.
        await donnees.lireEncartChallenge("2031-06-15", null),
      ]);
      expect(vu).not.toContain(a);
      expect(vu).not.toContain(b);
      expect(vu).not.toMatch(/"montantHtCents":(29000|61000|65000)\b/);
      expect(
        await donnees.lireAfficheChallenge(a, "2031-06-15", false, false, qui.avril),
      ).toBeNull();
      expect(await donnees.lireAfficheChallenge(a, "2031-06-15")).toBeNull();
      expect(
        await donnees.lireAfficheChallenge(a, "2031-06-15", false, false, qui.mars),
      ).toMatchObject({ debutLe: "2031-06-21", reserve: true });
      // Le règlement par son adresse reste lisible par tous.
      expect(await donnees.lireReglementChallenge(a, "2031-06-15")).toMatchObject({
        reserve: true,
      });
    });

    it("accord et règlements passés : jamais un réservé sans période", async () => {
      const [, accord] = await lire();
      const ids = async (id: string) =>
        (await accord.reglementsAAccepter(id, "2031-06-15")).map((c) => c.id);
      expect(await ids(qui.ancienne)).toContain(a);
      expect(await ids(qui.mars)).toContain(a);
      expect(await ids(qui.avril)).not.toContain(a);
      const passes = async (id: string) =>
        (await donnees.listerReglementsPasses("2031-07-05", id)).map((c) => c.id);
      expect(await passes(qui.mars)).toContain(a);
      expect(await passes(qui.avril)).not.toContain(a);
    });

    it("une période illisible : la lecture échoue, jamais « aucun » ni le challenge", async () => {
      const [lecture] = await lire();
      const panne = vi
        .spyOn(prisma.apporteurReseau, "findUnique")
        .mockRejectedValue(new Error("base") as never);
      try {
        await expect(donnees.lireEncartChallenge("2031-06-15", qui.mars)).rejects.toMatchObject({
          name: "PeriodeIllisible",
        });
        await expect(donnees.lireAnnonceChallenge("2031-06-15", qui.mars)).rejects.toMatchObject({
          name: "PeriodeIllisible",
        });
        expect(await lecture.lireVosChallenges(qui.mars, D("2031-06-15"))).toBeNull();
      } finally {
        panne.mockRestore();
      }
    });

    it("l'annonce du 20/05 : qui a une période, avec ses dates, une seule fois", async () => {
      const [, , etape] = await lire();
      // Quatre : la personne dont le contrat finit plus tard n'est pas encore écartée (voir `it.todo`).
      expect(await etape.compterDestinataires(await annonceDeA(), D("2031-05-20"))).toBe(4);
      await prisma.challengeApporteur.update({
        where: { id: a },
        data: { annonceDecision: "a_envoyer", annonceDecideeAt: D("2031-05-01") },
      });
      vi.stubEnv("APPORTEUR_CHALLENGES_ANNONCE_ENABLED", "false");
      await etape.etapeAnnonceChallenge(D("2031-05-20", "07:00"));
      expect(h.envois).toEqual([]);
      vi.stubEnv("APPORTEUR_CHALLENGES_ANNONCE_ENABLED", "true");
      const tard = (await personne("2031-05-25")).id;
      await etape.etapeAnnonceChallenge(D("2031-05-20", "07:00"));
      await etape.etapeAnnonceChallenge(D("2031-05-21", "07:00"));
      const recus = h.envois
        .map((e) => e.entityId)
        .filter((id) => id !== qui.fini)
        .sort();
      expect(recus).toEqual([qui.ancienne, qui.mars, qui.avenant].sort());
      for (const absent of [qui.avril, tard]) expect(recus).not.toContain(absent);
      const pour = (id: string) => h.envois.find((e) => e.entityId === id)!.payload;
      expect(pour(qui.ancienne)).toMatchObject({
        periode: "Il s'ouvre pour vous le 10 juin 2031.",
        reserve: "Il est réservé aux apporteurs qui ont fini Premiers pas.",
        accroche: "Un mot d'accroche.",
        gabaritRepli: "apporteur-lien-espace",
      });
      expect(pour(qui.mars)["periode"]).toBe("Il s'ouvre pour vous le 21 juin 2031.");
      expect(String(pour(qui.mars)["regle"])).toContain("entre le 21 et le 30 juin 2031");
      expect(String(pour(qui.ancienne)["regle"])).toContain("entre le 10 et le 30 juin 2031");
    });

    it.todo(
      "contrat qui finit avant sa période : pas d'annonce (attend une décision sur la garde)",
    );

    it("publication programmée : l'annonce seulement si l'accord le dit", async () => {
      const programmee =
        await import("@/features/apporteurs-reseau/challenge-publication-programmee");
      vi.stubEnv("APPORTEUR_CHALLENGES_PUBLICATION_PROGRAMMEE_ENABLED", "true");
      ilEst("2031-06-22");
      const programmer = async (debut: string, fin: string, paiement: string) => {
        const id = await brouillon({
          niveau: "mensuel",
          debut,
          fin,
          paiement,
          niveaux: NIVEAUX_A,
        });
        const c = await prisma.challengeApporteur.findUniqueOrThrow({ where: { id } });
        expect(
          await programmee.programmerPublication({
            id,
            jour: "2031-07-01",
            version: c.majAt.toISOString(),
            empreinte: await programmee.empreinteProgrammee(c),
            accord: "accord d'essai",
            auteur: h.admin,
            aujourdhui: "2031-06-22",
            confirmeDejaCommence: false,
            confirmeAffiche: false,
          }),
        ).toEqual({ ok: true });
        return id;
      };
      const avec = await programmer("2031-10-01", "2031-10-31", "2031-12-14");
      const sans = await programmer("2031-11-01", "2031-11-30", "2032-01-14");
      const ancien = await programmer("2031-12-01", "2031-12-31", "2032-02-14");
      expect(await programmee.choisirAnnonceProgrammee(avec, true, h.admin)).toEqual({ ok: true });
      // Un accord d'avant ce champ.
      const h0 = await prisma.challengeHistorique.findFirstOrThrow({ where: { objetId: ancien } });
      const apres = { ...(h0.apres as Record<string, string | boolean>) };
      delete apres["annoncer"];
      await prisma.challengeHistorique.create({
        data: {
          objetType: "challenge",
          objetId: ancien,
          apres,
          auteur: h.admin,
          motif: "accord ancien",
        },
      });
      ilEst("2031-07-01");
      await programmee.etapePublicationProgrammee(D("2031-07-01", "09:00"));
      const decision = async (id: string) => {
        const c = await prisma.challengeApporteur.findUniqueOrThrow({ where: { id } });
        return [c.statut, c.annonceDecision];
      };
      expect(await decision(avec)).toEqual(["publie", "a_envoyer"]);
      expect(await decision(sans)).toEqual(["publie", null]);
      expect(await decision(ancien)).toEqual(["publie", null]);
    });
  });
});
