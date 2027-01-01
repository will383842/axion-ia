/**
 * Harmonie des primes contre un vrai Postgres : deux challenges ensemble (une période propre à chacun, et un
 * mois), comparés à un calcul INDÉPENDANT ; puis des niveaux AJOUTÉS à un challenge publié, pour chaque
 * état possible d'une prime. Montants, seuils ajoutés et personnes INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/harmonie-primes-postgres.spec.ts
 *
 * Sème ses propres lignes, dans une année à lui. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ alertes: [] as Array<{ code: string; cibleId: string }> }));
vi.mock("@/auth", () => ({
  auth: async () => ({
    user: { id: "00000000-0000-4000-8000-000000000001", role: "super_admin" },
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/avoir-client", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/avoir-client")>()),
  prevenirAjustement: vi.fn(),
  prevenirRetenue: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async (a: { code: string; cibleId: string }) => {
    h.alertes.push({ code: a.code, cibleId: a.cibleId });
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

import { empreinteChallenge } from "@/features/apporteurs-reseau/challenge-regles";
import {
  genererReglement,
  type Marche,
} from "@/features/apporteurs-reseau/challenge-reglement-genere";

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

const MINIMUM = 90_000;
/** Seuil, montant en tout : la période de chacun, puis le mois. */
const PAS: Array<[number, number]> = [
  [1, 11_100],
  [2, 22_200],
  [3, 33_300],
  [4, 44_400],
];
const MOIS: Array<[number, number]> = [
  [2, 7_700],
  [5, 55_500],
  [8, 99_900],
];
/** Ajoutés ensuite. */
const PAS_AJOUTES: Array<[number, number]> = [
  [6, 70_700],
  [9, 123_400],
];
const ANNEE = 2034;
const d = (j: string) => new Date(`${j}T00:00:00Z`);
const plus = (jour: string, n: number): string =>
  new Date(d(jour).getTime() + n * 86_400_000).toISOString().slice(0, 10);
const niveauDu = (niveaux: ReadonlyArray<[number, number]>, n: number): number =>
  niveaux.filter(([seuil]) => n >= seuil).at(-1)?.[1] ?? 0;

/** Générateur à graine fixe : un échec se rejoue à l'identique. */
function hasard(graine: number) {
  let s = graine >>> 0;
  return (n: number) => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    return s % n;
  };
}

interface Vente {
  apporteurId: string;
  jour: string;
  paye: string;
  unites: number;
  parUnite: number;
  genre: "normale" | "propre" | "axion" | "autre";
  rendu?: { le: string; cents: number };
}

describe.skipIf(!jetable)("harmonie des primes sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let constat: typeof import("@/features/apporteurs-reseau/challenge-constat");
  let pas: typeof import("@/features/apporteurs-reseau/challenge-premiers-pas");
  let actions: typeof import("@/features/apporteurs-reseau/actions-primes-console");
  let simulation: typeof import("@/features/apporteurs-reseau/challenge-simulation");
  let primesArgent: typeof import("@/features/apporteurs-reseau/prime-challenge");
  const clientId = randomUUID();
  const clientPropreId = randomUUID();
  const apporteurs: string[] = [];
  const challenges: string[] = [];

  const nouvelApporteur = async (signe = `${ANNEE - 1}-11-02`) => {
    const id = randomUUID();
    apporteurs.push(id);
    await prisma.apporteurReseau.create({
      data: {
        id,
        prenom: "Alex",
        nom: "Essai",
        email: `${id}@exemple.invalid`,
        emailHash: id,
        statut: "signe",
        siren: "552100554",
        signeParSocieteAt: new Date(`${signe}T10:00:00Z`),
        signatureApporteur: { version: "2.13" },
      },
    });
    return id;
  };

  let rang = 0;
  /** La vente, sa facture payée et sa commission. Rend les identifiants. */
  const vendre = async (v: Vente) => {
    const journee = v.genre !== "autre";
    const ht = v.parUnite * v.unites;
    const suffixe = `${String((rang += 1)).padStart(5, "0")}-${randomUUID().slice(0, 12)}`;
    const client = v.genre === "propre" ? clientPropreId : clientId;
    const lignes = [
      {
        ...(journee ? { offreCode: "journee-ia" } : {}),
        designation: journee ? "Journée IA" : "Formation d'essai",
        quantite: v.unites,
        prixUnitaireHtCents: v.parUnite,
      },
    ];
    const devis = await prisma.devis.create({
      data: {
        numero: `HAR-D-${suffixe}`,
        clientId: client,
        lignes,
        montantTotalHtCents: ht,
        mentionTva: "TVA 20 %",
        dateValidite: d(`${ANNEE}-12-01`),
        acceptedAt: new Date(`${v.jour}T08:00:00Z`),
        journeeIa: journee,
      },
    });
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `HAR-F-${suffixe}`,
        clientId: client,
        devisId: devis.id,
        lignes,
        montantHtCents: ht,
        statut: "payee",
        emiseAt: new Date(`${v.jour}T10:00:00Z`),
        paidAt: new Date(`${v.paye}T12:00:00Z`),
        activite: journee ? "audit" : "formation",
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
      },
    });
    const commission = await prisma.commissionApporteur.create({
      data: {
        apporteurId: v.apporteurId,
        factureId: facture.id,
        activite: journee ? "audit" : "formation",
        palier: journee ? "journee-ia" : "formation-generale-1j",
        factureHtCents: ht,
        montantCents: 1_000,
        statut: "due",
      },
    });
    if (v.genre === "axion")
      await prisma.venteOrigine.create({
        data: {
          factureId: facture.id,
          origine: "trouvee_par_axion",
          preuve: "essai",
          poseePar: "essai",
          poseeLe: d(v.jour),
        },
      });
    return { factureId: facture.id, commissionId: commission.id, numero: facture.numero };
  };
  const rembourser = (factureId: string, cents: number, le: string) =>
    prisma.factureFormation.create({
      data: {
        numero: `HAR-A-${randomUUID().slice(0, 18)}`,
        clientId,
        avoirDeId: factureId,
        montantHtCents: -cents,
        statut: "emise",
        emiseAt: new Date(`${le}T10:00:00Z`),
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
      },
    });

  const publier = async (
    niveau: "demarrage" | "mensuel" | "temps_fort",
    niveaux: ReadonlyArray<[number, number]>,
    periode: { debutLe: string; finLe: string; paiementJusquAu: string },
    produitsEligibles?: string[],
  ) => {
    const id = randomUUID();
    challenges.push(id);
    const marches = niveaux.map(([seuil, montantHtCents]): Marche => ({
      seuil,
      montantHtCents,
      typeRecompense: "argent",
      libelleRecompense: null,
    }));
    const reglement = genererReglement({
      ...periode,
      marches,
      prixNetMinimumCents: MINIMUM,
      carenceJours: 0,
      ...(niveau === "demarrage"
        ? {
            deChacun: {
              dureeJours: 120,
              departLe: periode.debutLe,
              derniereSignatureLe: `${ANNEE}-12-31`,
            },
          }
        : {}),
    } as Parameters<typeof genererReglement>[0]);
    const regle = {
      titre: `Essai ${niveau} ${id.slice(0, 8)}`,
      ...periode,
      produit: "journee-ia" as const,
      critere: "facturees_dans_la_periode" as const,
      seuil: niveaux[0]![0],
      primeHtCents: niveaux[0]![1],
      reglement,
      ...(produitsEligibles ? { produitsEligibles } : {}),
    };
    await prisma.challengeApporteur.create({
      data: {
        ...regle,
        id,
        debutLe: d(periode.debutLe),
        finLe: d(periode.finLe),
        paiementJusquAu: d(periode.paiementJusquAu),
        reglementSha256: empreinteChallenge(
          regle,
          niveaux.map(([seuil, montantHtCents], i) => ({ marche: i + 1, seuil, montantHtCents })),
        ),
        prixNetMinimumCents: MINIMUM,
        niveau,
        version: 1,
        ...(niveau === "demarrage"
          ? {
              dureeIndividuelleJours: 120,
              departAuPlusTotLe: d(periode.debutLe),
              entrantsJusquAu: d(`${ANNEE}-12-31`),
            }
          : {}),
        statut: "publie",
        publieAt: d(periode.debutLe),
      },
    });
    await prisma.challengePalier.createMany({
      data: niveaux.map(([seuilJournees, montantHtCents], i) => ({
        challengeId: id,
        versionReglement: 1,
        rang: i + 1,
        seuilJournees,
        montantHtCents,
        libelle: `Palier ${i + 1}`,
      })),
    });
    return id;
  };
  const retirer = (ids: string[]) =>
    prisma.challengeApporteur.updateMany({
      where: { id: { in: ids } },
      data: { statut: "archive", publieAt: null },
    });

  /** L'horloge, à ce jour. Posée deux fois de suite sans être levée, elle resterait au premier. */
  const a_ = (jour: string) => {
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${jour}T14:00:00Z`) });
  };
  /** Un passage, dans l'ordre du vrai : le constat, puis le franchissement. */
  const passer = async (jour: string) => {
    a_(jour);
    expect(await constat.constaterChallengesAvecEtat(new Date())).toMatchObject({
      interrompu: null,
    });
    await pas.etapeConstatFranchissement(new Date());
  };
  const primeDe = (challengeId: string, apporteurId: string) =>
    prisma.challengePrime.findFirst({ where: { challengeId, apporteurId } });
  const attente = async (primeId: string) =>
    (
      await prisma.challengePrimeVersement.findMany({ where: { primeId, statut: "a_valider" } })
    ).reduce((n, v) => n + v.montantHtCents, 0);
  /** Les sommes vivantes de la prime, telles qu'elles partent en facture. */
  const sommes = async (primeId: string) => {
    const p = await prisma.challengePrime.findUniqueOrThrow({ where: { id: primeId } });
    return (await primesArgent.commissionsDeLaPrime(prisma, p))
      .filter((l) => !["annulee", "retenue", "reprise"].includes(l.commission.statut))
      .map((l) => ({ id: l.commission.id, cents: l.commission.montantCents ?? 0 }));
  };
  const total = async (primeId: string) => (await sommes(primeId)).reduce((n, s) => n + s.cents, 0);
  const valider = async (primeId: string) => {
    const p = await prisma.challengePrime.findUniqueOrThrow({ where: { id: primeId } });
    const vu = p.statut === "a_valider" ? p.montantHtCents! : await attente(primeId);
    return actions.validerPrime(primeId, true, "", undefined, vu);
  };
  const payer = async (primeId: string, jour: string) =>
    prisma.commissionApporteur.updateMany({
      where: { id: { in: (await sommes(primeId)).map((s) => s.id) } },
      data: { statut: "versee", verseeAt: d(jour) },
    });

  beforeAll(async () => {
    for (const n of ["CONSOLE", "PRIMES", "PALIERS"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    ({ prisma } = await import("@/lib/prisma"));
    constat = await import("@/features/apporteurs-reseau/challenge-constat");
    pas = await import("@/features/apporteurs-reseau/challenge-premiers-pas");
    actions = await import("@/features/apporteurs-reseau/actions-primes-console");
    simulation = await import("@/features/apporteurs-reseau/challenge-simulation");
    primesArgent = await import("@/features/apporteurs-reseau/prime-challenge");
    await prisma.client.createMany({
      data: [
        { id: clientId, numero: `HAR-${clientId.slice(0, 18)}`, raisonSociale: "Client d'essai" },
        {
          id: clientPropreId,
          numero: `HAR-${clientPropreId.slice(0, 18)}`,
          raisonSociale: "Entreprise de la personne",
          siren: "552100554",
        },
      ],
    });
  });

  // Ni challenge ouvert, ni vente qui compte encore, pour l'essai suivant.
  afterEach(async () => {
    vi.useRealTimers();
    await retirer(challenges);
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: { in: apporteurs } },
      data: { statut: "annulee" },
    });
  });

  afterAll(async () => {
    vi.useRealTimers();
    if (prisma) {
      await prisma.commissionApporteur.updateMany({
        where: { apporteurId: { in: apporteurs } },
        data: { statut: "annulee" },
      });
      await retirer(challenges);
      await prisma.$disconnect();
    }
    vi.unstubAllEnvs();
  });

  const PERIODE_PAS = {
    debutLe: `${ANNEE}-01-01`,
    finLe: `${ANNEE + 1}-04-30`,
    paiementJusquAu: `${ANNEE + 1}-06-14`,
  };
  const PERIODE_MOIS = {
    debutLe: `${ANNEE}-01-01`,
    finLe: `${ANNEE}-01-31`,
    paiementJusquAu: `${ANNEE}-03-17`,
  };

  it("deux challenges ensemble, ventes et remboursements au hasard : le total du calcul indépendant", async () => {
    const tirer = hasard(20340101);
    const idPas = await publier("demarrage", PAS, PERIODE_PAS);
    const idMois = await publier("mensuel", MOIS, PERIODE_MOIS);
    const passages = ["01-12", "02-03", "03-01", "03-18", "05-01", "06-20"].map(
      (x) => `${ANNEE}-${x}`,
    );
    const gens: Array<{ id: string; depart: string; ventes: Vente[] }> = [];
    for (let i = 0; i < 40; i += 1) {
      const signe = plus(`${ANNEE - 1}-12-20`, tirer(40));
      const depart = signe > PERIODE_PAS.debutLe ? signe : PERIODE_PAS.debutLe;
      const id = await nouvelApporteur(signe);
      const ventes = Array.from({ length: 1 + tirer(9) }, (): Vente => {
        const jour =
          [plus(depart, 120), plus(depart, 121), `${ANNEE}-01-31`, `${ANNEE}-02-01`][tirer(16)] ??
          plus(depart, tirer(3) ? tirer(28) : tirer(120));
        const genre = (["propre", "axion", "autre"] as const)[tirer(24)] ?? "normale";
        const unites = tirer(6) ? 1 : 2;
        const parUnite = [MINIMUM, MINIMUM - 1][tirer(8)] ?? 95_000 + tirer(50_000);
        const paye = [`${ANNEE}-03-17`, `${ANNEE}-03-18`][tirer(12)] ?? plus(jour, 1 + tirer(20));
        return {
          apporteurId: id,
          jour,
          paye: paye < jour ? jour : paye,
          unites,
          parUnite,
          genre,
          ...(tirer(7) === 0
            ? {
                rendu: {
                  le: plus(paye < jour ? jour : paye, 1 + tirer(60)),
                  // En entier, ou juste assez pour passer un centime sous le prix minimum, ou pile dessus.
                  cents:
                    [unites * parUnite, unites * (parUnite - MINIMUM) + 1][tirer(3)] ??
                    Math.max(1, unites * (parUnite - MINIMUM)),
                },
              }
            : {}),
        };
      });
      gens.push({ id, depart, ventes });
    }
    /** Écrit depuis les deux règlements, sans rien reprendre du site. */
    const compte = (v: Vente, le: string, debut: string, fin: string, limite: string): number => {
      if (v.genre !== "normale" || v.paye > le || v.jour < debut || v.jour > fin) return 0;
      if (v.paye > limite) return 0;
      const rendu = v.rendu && v.rendu.le <= le ? v.rendu.cents : 0;
      return v.parUnite * v.unites - rendu >= MINIMUM * v.unites ? v.unites : 0;
    };
    const vire = new Map<string, number>();
    let controles = 0;
    let avant = "";
    const faites = new Map<Vente, string>();
    for (const le of passages) {
      for (const g of gens)
        for (const v of g.ventes) {
          if (v.paye <= le && v.paye > avant) faites.set(v, (await vendre(v)).factureId);
          if (v.rendu && v.rendu.le <= le && v.rendu.le > avant)
            await rembourser(faites.get(v)!, v.rendu.cents, v.rendu.le);
        }
      avant = le;
      await passer(le);
      for (const g of gens)
        for (const [challengeId, niveaux, fin, limite, debut] of [
          [idPas, PAS, plus(g.depart, 120), plus(g.depart, 165), g.depart],
          [idMois, MOIS, PERIODE_MOIS.finLe, PERIODE_MOIS.paiementJusquAu, PERIODE_MOIS.debutLe],
        ] as const) {
          const n = g.ventes.reduce((s, v) => s + compte(v, le, debut, fin, limite), 0);
          const du = niveauDu(niveaux, n);
          const p = await primeDe(challengeId, g.id);
          const trace = JSON.stringify({ le, mois: challengeId === idMois, n, prime: p, g });
          // Le mois ne se constate qu'après son dernier jour.
          if (challengeId === idMois && le <= PERIODE_MOIS.finLe) {
            expect(p, trace).toBeNull();
            continue;
          }
          const deja = p ? (vire.get(p.id) ?? 0) : 0;
          controles += 1;
          if (!p) {
            expect(du, trace).toBe(0);
            continue;
          }
          if (p.statut === "a_valider") {
            expect(p.montantHtCents, trace).toBe(du);
            if (tirer(3) === 0) continue;
            expect(await valider(p.id), trace).toMatchObject({ ok: true });
          } else if (p.statut === "validee") {
            if ((await attente(p.id)) > 0 && tirer(3) > 0)
              expect(await valider(p.id), trace).toMatchObject({ ok: true });
          } else {
            // Sous le premier niveau : refusée par le recompte, ou en attente d'une décision.
            expect(du, trace).toBe(0);
            continue;
          }
          // Viré : acquis. Sinon : exactement le niveau atteint, moins ce qui attend une validation.
          expect((await total(p.id)) + (await attente(p.id)), trace).toBe(Math.max(deja, du));
          if (tirer(3) === 0) {
            await payer(p.id, le);
            vire.set(p.id, await total(p.id));
          }
        }
    }
    vi.useRealTimers();
    expect(controles).toBeGreaterThan(400);
    expect(vire.size).toBeGreaterThan(20);
    // Aucune commission de vente n'a bougé.
    const ventes = await prisma.commissionApporteur.findMany({
      where: { apporteurId: { in: gens.map((g) => g.id) }, activite: { not: "prime_challenge" } },
    });
    expect(ventes.every((c) => c.montantCents === 1_000 && c.statut === "due")).toBe(true);
    await retirer([idPas, idMois]);
  }, 300_000);

  const vendreN = async (apporteurId: string, n: number, jour: string) => {
    const out = [];
    for (let i = 0; i < n; i += 1)
      out.push(
        await vendre({
          apporteurId,
          jour,
          paye: jour,
          unites: 1,
          parUnite: 100_000,
          genre: "normale",
        }),
      );
    return out;
  };
  const COMPLEMENT =
    "Nouveaux niveaux, en plus des quatre premiers, qui ne changent pas.\n- À partir de 6 Journées : 707 € HT en tout.\n- À partir de 9 Journées : 1 234 € HT en tout.\nLa phrase « Il n’y a pas de niveau au-dessus de 4 Journées » ne s’applique plus : le niveau le plus haut est désormais celui de 9 Journées. Chaque montant reste un total : nous versons seulement la différence avec ce que vous avez déjà reçu pour ce challenge.";

  it("niveaux ajoutés : le complément exact dans chaque état de la prime", async () => {
    const id = await publier("demarrage", PAS, PERIODE_PAS);
    const TOUS = [...PAS, ...PAS_AJOUTES];
    const noms = [
      "sansPrime",
      "aValider",
      "validee",
      "payee",
      "corrigee",
      "refusee",
      "deuxNiveaux",
      "ventesDAvant",
      "remboursee",
    ] as const;
    const qui = {} as Record<(typeof noms)[number], string>;
    for (const n of noms) qui[n] = await nouvelApporteur();
    const prime = async (n: (typeof noms)[number]) => (await primeDe(id, qui[n]))!;
    const J1 = `${ANNEE}-01-10`;
    for (const n of noms) {
      if (n === "sansPrime") continue;
      await vendreN(qui[n], n === "ventesDAvant" ? 9 : 4, J1);
    }
    await passer(`${ANNEE}-01-11`);
    for (const n of noms) {
      if (n === "sansPrime" || n === "aValider") continue;
      const p = await prime(n);
      expect(p).toMatchObject({ statut: "a_valider", palierRang: 4, montantHtCents: 44_400 });
      if (n === "refusee") {
        expect(await actions.refuserPrime(p.id, "Motif d'essai")).toEqual({ ok: true });
        continue;
      }
      expect(await valider(p.id), n).toMatchObject({ ok: true });
      if (["payee", "deuxNiveaux"].includes(n)) await payer(p.id, `${ANNEE}-01-12`);
      if (n === "corrigee")
        expect(
          await actions.corrigerMontantPrime(p.id, 30_000, "erreur_calcul", "Motif d'essai"),
        ).toMatchObject({ ok: true });
    }

    a_(`${ANNEE}-02-01`);
    const avecPalier = (paliers: Array<[number, number]>, complement = COMPLEMENT) =>
      actions.appliquerAmelioration(
        id,
        {
          paliers: paliers.map(([seuil, montantHtCents]) => ({ seuil, montantHtCents })),
          complement,
        },
        "Motif d'essai",
      );
    // Une baisse d'un niveau publié est refusée, comme un montant qui n'est celui d'aucun niveau.
    expect(await avecPalier([...PAS.slice(0, 3), [4, 44_300], ...PAS_AJOUTES])).toMatchObject({
      ok: false,
    });
    expect(await avecPalier(TOUS, `${COMPLEMENT} La différence est de 527 € HT.`)).toMatchObject({
      ok: false,
    });
    expect(await avecPalier(TOUS)).toEqual({ ok: true });

    // Rien ne change pour qui n'a pas fait de vente de plus ; neuf ventes d'avant l'ajout comptent.
    await passer(`${ANNEE}-02-02`);
    expect(await attente((await prime("validee")).id)).toBe(0);
    expect(await attente((await prime("ventesDAvant")).id)).toBe(123_400 - 44_400);

    const J2 = `${ANNEE}-02-05`;
    const ventes = { sansPrime: 9, deuxNiveaux: 5, ventesDAvant: 0 } as Record<string, number>;
    const dernieres = {} as Record<string, Array<{ factureId: string }>>;
    for (const n of noms) dernieres[n] = await vendreN(qui[n], ventes[n] ?? 2, J2);
    a_(`${ANNEE}-02-06`);
    const prevue = await simulation.simulerChallenge(id, new Date());
    h.alertes.length = 0;
    await passer(`${ANNEE}-02-06`);

    const attendus: Partial<Record<(typeof noms)[number], [string, number, number]>> = {
      // statut, somme encore à valider, total une fois validé
      sansPrime: ["a_valider", 123_400, 123_400],
      aValider: ["a_valider", 70_700, 70_700],
      validee: ["validee", 70_700 - 44_400, 70_700],
      payee: ["validee", 70_700 - 44_400, 70_700],
      deuxNiveaux: ["validee", 123_400 - 44_400, 123_400],
      ventesDAvant: ["validee", 123_400 - 44_400, 123_400],
      remboursee: ["validee", 70_700 - 44_400, 70_700],
    };
    for (const [n, [statut, reste, fin]] of Object.entries(attendus)) {
      const p = await prime(n as (typeof noms)[number]);
      expect(p.statut, n).toBe(statut);
      expect(statut === "a_valider" ? p.montantHtCents : await attente(p.id), n).toBe(reste);
      if (!prevue.ok) throw new Error(prevue.code);
      expect(
        prevue.lignes.find((l) => l.apporteurId === p.apporteurId)?.aValiderHtCents,
        `simulation ${n}`,
      ).toBe(reste);
      expect(await valider(p.id), n).toMatchObject({ ok: true });
      expect(await total(p.id), n).toBe(fin);
      // Un second clic ne paie rien.
      expect((await valider(p.id)).ok, n).toBe(false);
      expect(await total(p.id), n).toBe(fin);
    }

    // Corrigée à la main, ou refusée : rien ne part seul, l'équipe est prévenue.
    const corrigee = await prime("corrigee");
    expect(corrigee).toMatchObject({ statut: "validee", montantHtCents: 30_000 });
    expect(await attente(corrigee.id)).toBe(0);
    expect(await total(corrigee.id)).toBe(30_000);
    expect(h.alertes).toContainEqual({
      code: "challenge_niveau_apres_correction",
      cibleId: corrigee.id,
    });
    const refusee = await prime("refusee");
    expect(refusee.statut).toBe("refusee");
    expect(h.alertes).toContainEqual({ code: "challenge_niveau_regagne", cibleId: refusee.id });
    // La correction retirée, le complément est proposé jusqu'au niveau ajouté.
    expect(await actions.retirerCorrection(corrigee.id, "Motif d'essai")).toMatchObject({
      ok: true,
    });
    await passer(`${ANNEE}-02-07`);
    expect((await total(corrigee.id)) + (await attente(corrigee.id))).toBe(70_700);
    // La prime refusée puis rétablie par une personne suit aussi les niveaux ajoutés.
    expect(await actions.retablirPrime(refusee.id, "Motif d'essai")).toMatchObject({ ok: true });
    await passer(`${ANNEE}-02-08`);
    expect(await prime("refusee")).toMatchObject({ statut: "a_valider", montantHtCents: 70_700 });

    // La pièce dit le bon niveau et le bon calcul.
    const payee = await prime("payee");
    const [premiere, seconde] = await sommes(payee.id);
    const titres = await primesArgent.titresDesPrimes(
      [premiere!, seconde!].map((s) => ({
        id: s.id,
        activite: "prime_challenge",
        palier: `challenge:${id}`,
      })),
    );
    expect(titres.get(premiere!.id)).toContain("niveau de 4 Journées");
    expect(titres.get(seconde!.id)).toContain(
      "niveau de 6 Journées : 707,00 € HT en tout, moins 444,00 € HT déjà comptés",
    );

    // Un remboursement avant virement ramène au niveau de 4 ; après virement, la somme reste acquise.
    await rembourser(dernieres["remboursee"]![0]!.factureId, 100_000, `${ANNEE}-02-09`);
    await payer(payee.id, `${ANNEE}-02-09`);
    await rembourser(dernieres["payee"]![0]!.factureId, 100_000, `${ANNEE}-02-09`);
    await passer(`${ANNEE}-02-10`);
    expect(await total((await prime("remboursee")).id)).toBe(44_400);
    expect(await total(payee.id)).toBe(70_700);
    // La vente refaite : le niveau revient, une seule fois.
    await vendreN(qui.remboursee, 1, `${ANNEE}-02-11`);
    await vendreN(qui.payee, 1, `${ANNEE}-02-11`);
    await passer(`${ANNEE}-02-12`);
    const r = await prime("remboursee");
    expect(await attente(r.id)).toBe(70_700 - 44_400);
    expect(await valider(r.id)).toMatchObject({ ok: true });
    expect(await total(r.id)).toBe(70_700);
    expect(await attente(payee.id)).toBe(0);
    vi.useRealTimers();
    await retirer([id]);
  }, 120_000);

  it("une vente compte dans les deux challenges : les deux primes s'ajoutent, comme le règlement le dit", async () => {
    const idPas = await publier("demarrage", PAS, PERIODE_PAS);
    const idMois = await publier("mensuel", MOIS, PERIODE_MOIS);
    const a = await nouvelApporteur();
    await vendreN(a, 8, `${ANNEE}-01-31`);
    await vendreN(a, 1, `${ANNEE}-02-01`);
    await passer(`${ANNEE}-02-02`);
    const [p, m] = [(await primeDe(idPas, a))!, (await primeDe(idMois, a))!];
    expect(await valider(p.id)).toMatchObject({ ok: true });
    expect(await valider(m.id)).toMatchObject({ ok: true });
    expect([await total(p.id), await total(m.id)]).toEqual([44_400, 99_900]);
    vi.useRealTimers();
    await retirer([idPas, idMois]);
  });

  it("un seul compteur sur deux mois : les ventes des deux mois s'ajoutent", async () => {
    const id = await publier("temps_fort", MOIS, {
      debutLe: `${ANNEE}-07-01`,
      finLe: `${ANNEE}-08-31`,
      paiementJusquAu: `${ANNEE}-10-15`,
    });
    const a = await nouvelApporteur();
    await vendreN(a, 3, `${ANNEE}-07-01`);
    await vendreN(a, 2, `${ANNEE}-08-31`);
    await vendreN(a, 3, `${ANNEE}-09-01`);
    await passer(`${ANNEE}-09-02`);
    const p = (await primeDe(id, a))!;
    expect(p).toMatchObject({ nbJournees: 5, montantHtCents: 55_500 });
    expect(await valider(p.id)).toMatchObject({ ok: true });
    expect(await total(p.id)).toBe(55_500);
  });

  it("améliorer un challenge qui compte aussi les formations le laisse constatable", async () => {
    const id = await publier("demarrage", PAS, PERIODE_PAS, ["journee-ia", "formation"]);
    a_(`${ANNEE}-02-01`);
    expect(
      await actions.appliquerAmelioration(
        id,
        {
          paliers: [...PAS, ...PAS_AJOUTES].map(([seuil, montantHtCents]) => ({
            seuil,
            montantHtCents,
          })),
          complement: COMPLEMENT,
        },
        "Motif d'essai",
      ),
    ).toEqual({ ok: true });
    const r = await constat.constaterChallengesAvecEtat(new Date(), { challengeId: id });
    vi.useRealTimers();
    await retirer([id]);
    expect(r.interrompu).toBeNull();
  });

  it("relever le montant d'un niveau pendant la période relève la prime à valider", async () => {
    const id = await publier("demarrage", PAS, PERIODE_PAS);
    const a = await nouvelApporteur();
    await vendreN(a, 2, `${ANNEE}-01-10`);
    await passer(`${ANNEE}-01-11`);
    const paliers = PAS.map(([seuil, montantHtCents]) => ({
      seuil,
      montantHtCents: seuil === 2 ? 25_000 : montantHtCents,
    }));
    expect(
      await actions.appliquerAmelioration(
        id,
        { paliers, complement: "À partir de 2 Journées : 250 € HT en tout." },
        "Motif d'essai",
      ),
    ).toEqual({ ok: true });
    await passer(`${ANNEE}-01-13`);
    expect(await primeDe(id, a)).toMatchObject({ statut: "a_valider", montantHtCents: 25_000 });
  });

  it("relever un niveau ne touche pas une prime corrigée à la main", async () => {
    const id = await publier("demarrage", PAS, PERIODE_PAS);
    const a = await nouvelApporteur();
    await vendreN(a, 2, `${ANNEE}-01-10`);
    await passer(`${ANNEE}-01-11`);
    const avant = (await primeDe(id, a))!;
    expect(
      await actions.corrigerMontantPrime(avant.id, 12_000, "erreur_calcul", "Motif d'essai"),
    ).toMatchObject({ ok: true });
    const paliers = PAS.map(([seuil, montantHtCents]) => ({
      seuil,
      montantHtCents: seuil === 2 ? 25_000 : montantHtCents,
    }));
    expect(
      await actions.appliquerAmelioration(
        id,
        { paliers, complement: "À partir de 2 Journées : 250 € HT en tout." },
        "Motif d'essai",
      ),
    ).toEqual({ ok: true });
    await passer(`${ANNEE}-01-13`);
    expect(await primeDe(id, a)).toMatchObject({
      statut: "a_valider",
      montantHtCents: 12_000,
      versionReglement: 1,
    });
    vi.useRealTimers();
    await retirer([id]);
  });
});
