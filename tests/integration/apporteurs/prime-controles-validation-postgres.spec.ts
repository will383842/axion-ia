/**
 * Contrôles à la validation d'une prime, contre un vrai Postgres : somme affichée, niveaux éteints,
 * encaissement de la vente, somme partielle, jour du dernier rapport. Montants et personnes INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/prime-controles-validation-postgres.spec.ts
 *
 * Mêmes simulations que `prime-complement-postgres.spec.ts`. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ alertes: [] as string[], clics: 0 }));
const ADMIN = vi.hoisted(() => "00000000-0000-4000-8000-00000000ad77");
const AUTRE_ADMIN = vi.hoisted(() => "00000000-0000-4000-8000-00000000ad78");
// Un clic sur deux vient d'une autre personne.
vi.mock("@/auth", () => ({
  auth: async () => ({
    user: { id: h.clics++ % 2 === 0 ? ADMIN : AUTRE_ADMIN, role: "super_admin" },
  }),
}));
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

// Le circuit de paiement des lots n'est pas prêt : l'interrupteur est simulé pour le parcours d'un lot.
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-nature", () => ({
  challengesNatureActifs: () => true,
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

import { empreinteChallenge } from "@/features/apporteurs-reseau/challenge-regles";
import { datePromisePrime as promesse } from "@/features/apporteurs-reseau/date-promise-prime";

const NIVEAUX = [
  [1, 2, 11_100],
  [2, 6, 33_300],
  [3, 10, 77_700],
] as const;
const APRES = new Date("2020-02-10T08:00:00Z");

describe.skipIf(!jetable)("contrôles à la validation d'une prime sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let actions: typeof import("@/features/apporteurs-reseau/actions-primes-console");
  let lot: typeof import("@/features/apporteurs-reseau/actions-primes-lot");
  let constat: typeof import("@/features/apporteurs-reseau/challenge-constat");
  const apporteurs: string[] = [];
  const clientId = randomUUID();
  const challenges: string[] = [];
  let challengeId = "";
  let a1 = "";
  let reglement = "Règlement d'essai.";

  const nouvelApporteur = async () => {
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
        siren: "123456789",
        signeParSocieteAt: new Date("2019-01-02T10:00:00Z"),
      },
    });
    return id;
  };

  /** Une commande de Journées IA, facturée le 15 janvier et payée. Rend l'identifiant de sa commission. */
  const commande = async (apporteurId: string, journees: number) => {
    const lignes = [
      {
        offreCode: "journee-ia",
        designation: "Journée IA",
        quantite: journees,
        prixUnitaireHtCents: 100_000,
      },
    ];
    const suffixe = randomUUID().slice(0, 18);
    const devis = await prisma.devis.create({
      data: {
        numero: `ESSAI-D-${suffixe}`,
        clientId,
        lignes,
        montantTotalHtCents: 100_000 * journees,
        mentionTva: "TVA 20 %",
        dateValidite: new Date("2020-03-01"),
        journeeIa: true,
      },
    });
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `ESSAI-F-${suffixe}`,
        clientId,
        devisId: devis.id,
        lignes,
        montantHtCents: 100_000 * journees,
        statut: "payee",
        emiseAt: new Date("2020-01-15T10:00:00Z"),
        paidAt: new Date("2020-01-20T10:00:00Z"),
        activite: "audit",
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
        montantTvaCents: 20_000 * journees,
        montantTtcCents: 120_000 * journees,
        tvaExoneree: false,
        regimeTva: "assujetti",
      },
    });
    const c = await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: facture.id,
        activite: "formation",
        factureHtCents: 100_000 * journees,
        montantCents: 1_000,
        statut: "due",
      },
    });
    return c.id;
  };

  const constater = () => constat.constaterChallengesAvecEtat(APRES, { challengeId });
  const primeDe = (apporteurId: string) =>
    prisma.challengePrime.findFirstOrThrow({ where: { challengeId, apporteurId } });
  beforeAll(async () => {
    for (const n of ["CONSOLE", "PRIMES", "PALIERS"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    ({ prisma } = await import("@/lib/prisma"));
    actions = await import("@/features/apporteurs-reseau/actions-primes-console");
    constat = await import("@/features/apporteurs-reseau/challenge-constat");
    lot = await import("@/features/apporteurs-reseau/actions-primes-lot");
    // La trace pointe un vrai compte de la console.
    for (const id of [ADMIN, AUTRE_ADMIN])
      await prisma.adminUser.upsert({
        where: { id },
        update: {},
        create: {
          id,
          email: `controles-${id.slice(-4)}@exemple.invalid`,
          name: "Essai",
          passwordHash: "x",
          role: "super_admin",
        },
      });
    await prisma.client.create({
      data: {
        id: clientId,
        numero: `ESSAI-C-${clientId.slice(0, 18)}`,
        raisonSociale: "Client d'essai",
      },
    });
  });

  const nouveauChallenge = async () => {
    // Même période pour chaque essai : les Journées des essais d'avant ne comptent plus.
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: { in: apporteurs } },
      data: { statut: "annulee" },
    });
    await prisma.challengeApporteur.updateMany({
      where: { id: { in: challenges } },
      data: { statut: "brouillon" },
    });
    challengeId = randomUUID();
    challenges.push(challengeId);
    // Empreinte de publication, niveaux compris : le second argument sert dès que la fonction le lit.
    const reglementSha256 = (empreinteChallenge as (regle: unknown, paliers: unknown) => string)(
      {
        titre: "Challenge d'essai",
        debutLe: "2020-01-01",
        finLe: "2020-01-31",
        paiementJusquAu: "2020-03-31",
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        seuil: 2,
        primeHtCents: 11_100,
        reglement,
      },
      NIVEAUX.map(([marche, seuil, montantHtCents]) => ({ marche, seuil, montantHtCents })),
    );
    await prisma.challengeApporteur.create({
      data: {
        reglementSha256,
        id: challengeId,
        titre: "Challenge d'essai",
        debutLe: new Date("2020-01-01"),
        finLe: new Date("2020-01-31"),
        paiementJusquAu: new Date("2020-03-31"),
        produit: "journee-ia",
        critere: "facturees_dans_la_periode",
        niveau: "mensuel",
        version: 1,
        seuil: 2,
        primeHtCents: 11_100,
        reglement,
        statut: "publie",
        publieAt: new Date("2020-01-01"),
      },
    });
    await prisma.challengePalier.createMany({
      data: NIVEAUX.map(([rang, seuilJournees, montantHtCents]) => ({
        challengeId,
        versionReglement: 1,
        rang,
        seuilJournees,
        montantHtCents,
        libelle: `Niveau ${rang}`,
      })),
    });
  };
  beforeEach(async () => {
    h.alertes.length = 0;
    reglement = "Règlement d'essai.";
    await nouveauChallenge();
    a1 = await nouvelApporteur();
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (!prisma) return;
    // Primes et versements ne se suppriment pas (déclencheurs de la base) : levés pour ce seul ménage d'essai.
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL session_replication_role = replica`;
      const primes = await tx.challengePrime.findMany({
        where: { challengeId: { in: challenges } },
        select: { id: true },
      });
      await tx.challengeRemiseLot.deleteMany({
        where: { primeId: { in: primes.map((p) => p.id) } },
      });
      await tx.challengePrimeVersement.deleteMany({
        where: { primeId: { in: primes.map((p) => p.id) } },
      });
      await tx.challengePrime.deleteMany({ where: { challengeId: { in: challenges } } });
      await tx.challengePalier.deleteMany({ where: { challengeId: { in: challenges } } });
      await tx.challengeApporteur.deleteMany({ where: { id: { in: challenges } } });
      // Les numéros d'avoir pris par « ramener » sont réservés à leur apporteur : sans ce ménage, un second
      // passage sur la même base les reprendrait pour un autre et la base refuserait.
      await tx.garantieJourneeIa.deleteMany({ where: { clientId } });
      await tx.payment.deleteMany({ where: { factureFormation: { clientId } } });
      await tx.$executeRaw`DELETE FROM apporteur_numeros_reserves WHERE apporteur_id = ANY(${apporteurs}::uuid[])`;
      await tx.$executeRaw`DELETE FROM pieces_autofacture_apporteur WHERE apporteur_id = ANY(${apporteurs}::uuid[])`;
    });
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.factureFormation.deleteMany({ where: { clientId } });
    await prisma.devis.deleteMany({ where: { clientId } });
    await prisma.client.deleteMany({ where: { id: clientId } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.activityLog.deleteMany({
      where: { adminUserId: { in: [ADMIN, AUTRE_ADMIN] } },
    });
    await prisma.adminUser.deleteMany({ where: { id: { in: [ADMIN, AUTRE_ADMIN] } } });
    await prisma.$disconnect();
  });

  const commissions = async () =>
    (
      await prisma.commissionApporteur.findMany({
        where: { apporteurId: a1, activite: "prime_challenge" },
      })
    ).map((c) => c.montantCents);
  const factureDe = async (commissionId: string) =>
    (await prisma.commissionApporteur.findUniqueOrThrow({ where: { id: commissionId } })).factureId;
  const prime = async (journees: number) => {
    await commande(a1, journees);
    await constater();
    return primeDe(a1);
  };

  it("A1 : la somme a changé depuis l'affichage, rien n'est écrit ; relue, elle passe", async () => {
    const vue = await prime(2);
    await commande(a1, 4);
    await constater();
    expect(await actions.validerPrime(vue.id, true, "", null, 11_100)).toMatchObject({
      ok: false,
      code: "montant_change",
    });
    expect(await commissions()).toEqual([]);
    expect(await actions.validerPrime(vue.id, true, "", null, 33_300)).toEqual({ ok: true });
    expect(await commissions()).toEqual([33_300]);
  });

  it("A1 : des ventes non encore constatées, jamais plus que la somme affichée", async () => {
    const vue = await prime(2);
    await commande(a1, 4);
    expect(await actions.validerPrime(vue.id, true, "", null, 11_100)).toMatchObject({
      ok: false,
      code: "montant_plus_haut",
    });
    expect(await commissions()).toEqual([]);
  });

  it("A1 : en lot, la somme affichée part avec la case", async () => {
    const vue = await prime(2);
    await commande(a1, 4);
    await constater();
    // Le compte de Journées transmis est le bon : seule la somme est restée celle d'avant.
    expect(
      await lot.validerPrimesEnLot(challengeId, [vue.id], { [vue.id]: 6 }, { [vue.id]: 11_100 }),
    ).toMatchObject({ validees: [], refusees: [{ code: "montant_change" }] });
    expect(await commissions()).toEqual([]);
  });

  it("A4 : niveaux éteints, rien n'est constaté ni validé", async () => {
    const vue = await prime(2);
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    try {
      const b = await nouvelApporteur();
      await commande(b, 2);
      expect(await constater()).toMatchObject({ creees: 0 });
      expect(await prisma.challengePrime.count({ where: { challengeId } })).toBe(1);
      expect(await actions.validerPrime(vue.id, true, "", null, 11_100)).toMatchObject({
        ok: false,
        code: "paliers_eteints",
      });
      expect(await commissions()).toEqual([]);
    } finally {
      vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    }
  });

  it("B3 : sans encaissement enregistré, la prime attend ; enregistré, elle passe", async () => {
    const c = await commande(a1, 2);
    await constater();
    const vue = await primeDe(a1);
    vi.stubEnv("APPORTEUR_ENCAISSEMENT_REJETE_ENABLED", "true");
    try {
      expect(await actions.validerPrime(vue.id, true, "", null, 11_100)).toMatchObject({
        ok: false,
        code: "encaissement",
      });
      expect(await commissions()).toEqual([]);
      await prisma.payment.create({
        data: {
          factureFormationId: await factureDe(c),
          provider: "manual_wire",
          type: "balance",
          status: "succeeded",
          amountCents: 240_000,
          paidAt: new Date("2020-01-20T10:00:00Z"),
        },
      });
      expect(await actions.validerPrime(vue.id, true, "", null, 11_100)).toEqual({ ok: true });
      expect(await commissions()).toEqual([11_100]);
    } finally {
      vi.stubEnv("APPORTEUR_ENCAISSEMENT_REJETE_ENABLED", "");
    }
  });

  it("B4 : un niveau plus bas au clic, la somme versée et ce qui manque sont dits", async () => {
    await commande(a1, 2);
    const seconde = await commande(a1, 4);
    await constater();
    const vue = await primeDe(a1);
    await prisma.commissionApporteur.update({
      where: { id: seconde },
      data: { statut: "annulee" },
    });
    expect(await actions.validerPrime(vue.id, true, "", null, 33_300)).toEqual({
      ok: true,
      verseCents: 11_100,
      attendCents: 22_200,
    });
    expect(await commissions()).toEqual([11_100]);
  });

  it.each([
    [
      "65 jours",
      "Chaque niveau atteint est versé au plus tard le 31 mars 2020, ou 65 jours après la remise du dernier rapport nécessaire pour l'atteindre si cette date est plus tardive.",
      "2020-05-06",
    ],
    // Les règlements 2027 ne parlent pas de « jours après la remise du dernier rapport ».
    [
      "le 10",
      "Chaque niveau a sa propre date : il est versé au plus tard le 10 du mois qui suit le paiement en entier de la Journée qui le fait atteindre ou, si elle est plus tardive, la fin de la vérification du dernier rapport nécessaire (30 jours après sa remise).",
      null,
    ],
  ])("B2 : la prime garde le jour du dernier rapport (%s)", async (_, quand, promise) => {
    reglement = `Règlement d'essai. La prime attend 30 jours après la remise du rapport de chaque Journée nécessaire au niveau versé. ${quand}`;
    // La période est la même pour chaque essai : un challenge neuf, avec ce règlement.
    await nouveauChallenge();
    const c = await commande(a1, 2);
    const facture = await prisma.factureFormation.findUniqueOrThrow({
      where: { id: await factureDe(c) },
    });
    await prisma.garantieJourneeIa.createMany({
      data: ["2020-01-13", "2020-01-14"].map((jour) => ({
        clientId,
        devisId: facture.devisId,
        prixHtCents: 100_000,
        seuilHtCents: 500_000,
        dateJournee: new Date(jour),
        rapportRemisLe: new Date("2020-03-02"),
      })),
    });
    await constater();
    const vue = await primeDe(a1);
    expect(await actions.validerPrime(vue.id, true, "", null, 11_100)).toEqual({ ok: true });
    const lue = await primeDe(a1);
    const preuves = lue.preuves as unknown as Parameters<typeof promesse>[0]["preuves"];
    expect(preuves.map((p) => p.rapportRemisLe)).toEqual(preuves.map(() => "2020-03-02"));
    // 2 mars 2020 + 65 jours.
    if (promise) expect(promesse({ reglement, seuil: 2, preuves })).toBe(promise);
  });

  const encaisser = async (c: string, amountCents: number) =>
    prisma.payment.create({
      data: {
        factureFormationId: await factureDe(c),
        provider: "manual_wire",
        type: "balance",
        status: "succeeded",
        amountCents,
        paidAt: new Date("2020-01-20T10:00:00Z"),
      },
    });

  it("B3 : une vente en trop non encaissée ne retient ni le niveau gagné, ni son complément ensuite", async () => {
    await encaisser(await commande(a1, 2), 240_000);
    const attend = await commande(a1, 4);
    await constater();
    const vue = await primeDe(a1);
    vi.stubEnv("APPORTEUR_ENCAISSEMENT_REJETE_ENABLED", "true");
    try {
      expect(await actions.validerPrime(vue.id, true, "", null, 33_300)).toEqual({
        ok: true,
        verseCents: 11_100,
        attendCents: 22_200,
      });
      await encaisser(attend, 480_000);
      await constater();
      const reste = await prisma.challengePrimeVersement.findFirstOrThrow({
        where: { primeId: vue.id, statut: "a_valider" },
      });
      expect(await actions.validerPrime(vue.id, true, "", reste.id, 22_200)).toEqual({ ok: true });
      expect((await commissions()).sort()).toEqual([11_100, 22_200]);
    } finally {
      vi.stubEnv("APPORTEUR_ENCAISSEMENT_REJETE_ENABLED", "");
    }
  });

  it("B2 : le rapport tardif d'une Journée dont le niveau n'a pas besoin ne repousse pas la date", () => {
    const preuve = (jourFacture: string, rapportRemisLe: string) => ({
      journees: 1,
      jourFacture,
      payeeIntegralementLe: "2020-01-20",
      rapportRemisLe,
    });
    expect(
      promesse({
        reglement:
          "Chaque niveau atteint est versé au plus tard le 31 mars 2020, ou 65 jours après la remise du dernier rapport nécessaire pour l'atteindre si cette date est plus tardive.",
        seuil: 2,
        preuves: [
          preuve("2020-01-05", "2020-03-20"),
          preuve("2020-01-06", "2020-03-01"),
          preuve("2020-01-07", "2020-03-02"),
        ],
      }),
    ).toBe("2020-05-06");
  });

  describe("une commande de plusieurs Journées étalées", () => {
    const ATTEND =
      "Règlement d'essai. La prime attend 30 jours après la remise du rapport de chaque Journée nécessaire au niveau versé. Le niveau que vous atteignez sans elle est versé normalement. Chaque niveau atteint est versé au plus tard";
    const EN_JOURS = `${ATTEND} le 31 mars 2020, ou 65 jours après la remise du dernier rapport nécessaire pour l'atteindre si cette date est plus tardive.`;
    const LE_DIX = `${ATTEND} le 10 avril 2020 ou, si la vérification du dernier rapport nécessaire finit après le mois de mars 2020, au plus tard le 10 du mois qui suit la fin de cette vérification.`;
    const JOUR = (n: number) => new Date(Date.UTC(2020, 0, n));

    /** Une commande, un dossier par Journée : le jour de chaque rapport, ou `null` s'il n'est pas remis. */
    const etalee = async (rapports: ReadonlyArray<string | null>) => {
      const factureId = await factureDe(await commande(a1, rapports.length));
      const { devisId } = await prisma.factureFormation.findUniqueOrThrow({
        where: { id: factureId },
      });
      const dossiers: string[] = [];
      for (const [i, r] of rapports.entries())
        dossiers.push(
          (
            await prisma.garantieJourneeIa.create({
              data: {
                clientId,
                devisId,
                prixHtCents: 100_000,
                seuilHtCents: 500_000,
                dateJournee: JOUR(i + 1),
                rapportRemisLe: r ? new Date(r) : null,
              },
            })
          ).id,
        );
      return { factureId, dossiers };
    };
    const remettre = (ids: readonly string[], le: string) =>
      prisma.garantieJourneeIa.updateMany({
        where: { id: { in: [...ids] } },
        data: { rapportRemisLe: new Date(le) },
      });
    /** Comme en production, un avoir ne porte pas le devis. */
    const avoir = async (v: { factureId: string }, journees: number) =>
      prisma.factureFormation.create({
        data: {
          numero: `ESSAI-A-${randomUUID().slice(0, 18)}`,
          clientId,
          avoirDeId: v.factureId,
          lignes: [],
          montantHtCents: -100_000 * journees,
          statut: "emise",
          emiseAt: new Date("2020-02-01T10:00:00Z"),
          activite: "audit",
          destinataire: "entreprise",
          destinataireNom: "Société d'essai",
          montantTvaCents: -20_000 * journees,
          montantTtcCents: -120_000 * journees,
          tvaExoneree: false,
          regimeTva: "assujetti",
        },
      });
    const vues = async () => {
      await constater();
      const vue = await primeDe(a1);
      const reste = await prisma.challengePrimeVersement.findFirst({
        where: { primeId: vue.id, statut: "a_valider" },
      });
      return { vue, reste };
    };
    const valider = (id: string, montant: number, reste?: string) =>
      actions.validerPrime(id, true, "", reste ?? null, montant);
    /** Quatre clics ensemble, de deux personnes : ce qu'ils ont rendu. */
    const quatreClics = async (id: string, montant: number, reste?: string) => {
      const r = await Promise.all([1, 2, 3, 4].map(() => valider(id, montant, reste)));
      return { oui: r.filter((x) => x.ok), non: r.filter((x) => !x.ok) };
    };
    const TOT = ["01", "02", "03", "04", "05", "06"].map((j) => `2020-02-${j}`);

    beforeEach(async () => {
      await prisma.garantieJourneeIa.deleteMany({ where: { clientId } });
      reglement = LE_DIX;
      await nouveauChallenge();
    });

    it.each([
      // Deuxième rapport (2 février) + 65 jours ; dixième (20 mai) + 65 jours.
      ["en jours", EN_JOURS, "2020-04-07", "2020-07-24"],
      // Le 10 avril ; vérifiée le 19 juin, donc le 10 juillet.
      ["le 10 du mois", LE_DIX, "2020-04-10", "2020-07-10"],
    ])("le niveau acquis, puis le complément, une fois chacun (%s)", async (_, texte, d1, d2) => {
      reglement = texte;
      await nouveauChallenge();
      const v = await etalee([...TOT, null, null, null, null, null]);
      const { vue } = await vues();
      expect(vue).toMatchObject({ nbJournees: 11, montantHtCents: 77_700 });

      const premier = await quatreClics(vue.id, 77_700);
      expect(premier.oui).toEqual([{ ok: true, verseCents: 33_300, attendCents: 44_400 }]);
      expect(premier.non).toHaveLength(3);
      expect(await commissions()).toEqual([33_300]);

      // La date de chaque facture vient du règlement : celle de ses propres Journées.
      const { echeancesPrimes } = await import("@/features/apporteurs-reseau/echeance-prime");
      const promise = async (montantCents: number) => {
        const c = await prisma.commissionApporteur.findFirstOrThrow({
          where: { apporteurId: a1, activite: "prime_challenge", montantCents },
        });
        const [e] = await echeancesPrimes([c], new Date("2020-03-10T10:00:00Z"));
        return e!.promise!.toISOString().slice(0, 10);
      };
      expect(await promise(33_300)).toBe(d1);

      // Il manque quatre rapports au dernier niveau : rien de plus.
      const { reste } = await vues();
      expect(reste?.montantHtCents).toBe(44_400);
      expect(await valider(vue.id, 44_400, reste!.id)).toMatchObject({
        ok: false,
        code: "rapport_non_date",
      });
      expect(await commissions()).toEqual([33_300]);

      // Le dixième rapport arrive, le onzième jamais : le complément suit, une fois.
      await remettre(v.dossiers.slice(6, 10), "2020-05-20");
      const second = await quatreClics(vue.id, 44_400, reste!.id);
      expect(second.oui).toEqual([{ ok: true }]);
      expect((await commissions()).sort()).toEqual([33_300, 44_400]);
      expect(await promise(33_300)).toBe(d1);
      expect(await promise(44_400)).toBe(d2);
      await vues();
      expect(await valider(vue.id, 44_400)).toMatchObject({ ok: false, code: "deja_decidee" });
      expect((await commissions()).sort()).toEqual([33_300, 44_400]);
    });

    it("rapport remis depuis moins de 30 jours : la Journée attend, les autres se versent", async () => {
      const recent = new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10);
      await etalee(["2020-02-01", "2020-02-02", recent, recent, recent, recent]);
      const { vue } = await vues();
      expect(await valider(vue.id, 33_300)).toEqual({
        ok: true,
        verseCents: 11_100,
        attendCents: 22_200,
      });
      const { reste } = await vues();
      expect(await valider(vue.id, 22_200, reste!.id)).toMatchObject({ code: "attente_rapport" });
      expect(await commissions()).toEqual([11_100]);
    });

    it("part vérifiable : lue comme la validation, sans rien écrire", async () => {
      await etalee([...TOT, null, null, null, null, null]);
      const { vue } = await vues();
      const traces = () => prisma.activityLog.count({ where: { targetId: vue.id } });
      const avant = await traces();
      const lire = () => actions.validerPrime(vue.id, true, "", undefined, undefined, true);
      expect(await lire()).toEqual({ ok: true, verifiableHtCents: 33_300 });
      expect(await commissions()).toEqual([]);
      expect(await primeDe(a1)).toMatchObject({ statut: "a_valider", motif: vue.motif });
      expect(await traces()).toBe(avant);
      // La même somme que le clic.
      expect(await valider(vue.id, 77_700)).toMatchObject({ ok: true, verseCents: 33_300 });
    });

    it("part vérifiable sous le premier niveau : zéro, et aucun motif écrit", async () => {
      await etalee(["2020-02-01", null, null]);
      const { vue } = await vues();
      expect(await actions.validerPrime(vue.id, true, "", undefined, undefined, true)).toEqual({
        ok: true,
        verifiableHtCents: 0,
      });
      expect(await primeDe(a1)).toMatchObject({ statut: "a_valider", motif: vue.motif });
    });

    it("sous le premier niveau vérifié : rien", async () => {
      await etalee(["2020-02-01", null, null]);
      const { vue } = await vues();
      expect(await valider(vue.id, 11_100)).toMatchObject({ code: "rapport_non_date" });
      expect(await commissions()).toEqual([]);
    });

    it("avoir de cinq Journées après le premier versement : aucun complément", async () => {
      const v = await etalee([...TOT, null, null, null, null, null]);
      const { vue } = await vues();
      expect(await valider(vue.id, 77_700)).toMatchObject({ ok: true, verseCents: 33_300 });
      const attendait = (await vues()).reste!;
      await avoir(v, 5);
      await remettre(v.dossiers, "2020-02-10");
      // Avant comme après le constat, le complément ne se verse plus.
      expect(await valider(vue.id, 44_400, attendait.id)).toMatchObject({ ok: false });
      expect((await vues()).reste).toBeNull();
      expect(await commissions()).toEqual([33_300]);
    });

    it("Journée remboursée avant tout versement : les dix autres, une fois", async () => {
      const v = await etalee([...TOT, ...TOT.slice(0, 4), null]);
      await avoir(v, 1);
      await prisma.garantieJourneeIa.update({
        where: { id: v.dossiers[10]! },
        data: { decision: "remboursement", demandeRecueLe: JOUR(20) },
      });
      const { vue } = await vues();
      expect(vue).toMatchObject({ nbJournees: 10, montantHtCents: 77_700 });
      const r = await quatreClics(vue.id, 77_700);
      expect(r.oui).toEqual([{ ok: true }]);
      expect(await commissions()).toEqual([77_700]);
    });

    it("Journée remboursée, les suivantes pas encore tenues : cinq vérifiées ne paient pas le niveau de six", async () => {
      const v = await etalee([...TOT, null, null, null, null, null]);
      // Les cinq dernières n'ont pas encore de dossier ; la sixième est rendue, avec son avoir.
      await prisma.garantieJourneeIa.deleteMany({ where: { id: { in: v.dossiers.slice(6) } } });
      await avoir(v, 1);
      await prisma.garantieJourneeIa.update({
        where: { id: v.dossiers[5]! },
        data: { decision: "remboursement", demandeRecueLe: JOUR(40) },
      });
      const { vue } = await vues();
      expect(vue).toMatchObject({ nbJournees: 10, montantHtCents: 77_700 });
      expect(await valider(vue.id, 77_700)).toEqual({
        ok: true,
        verseCents: 11_100,
        attendCents: 66_600,
      });
      expect(await commissions()).toEqual([11_100]);
    });

    it("prix minimum : la Journée remboursée en entier reste au compte, mais ne débloque aucun niveau", async () => {
      vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "90000");
      reglement = `Prix : une Journée compte seulement si son prix net facturé, remises déduites, est d’au moins 900 € HT. ${LE_DIX}`;
      await nouveauChallenge();
      const v = await etalee([...TOT, null, null, null, null, null]);
      await prisma.garantieJourneeIa.deleteMany({ where: { id: { in: v.dossiers.slice(6) } } });
      await avoir(v, 1);
      await prisma.garantieJourneeIa.update({
        where: { id: v.dossiers[5]! },
        data: {
          decision: "remboursement",
          demandeRecueLe: JOUR(40),
          montantRembourseCents: 120_000,
        },
      });
      const { vue } = await vues();
      expect(vue).toMatchObject({ nbJournees: 11, montantHtCents: 77_700 });
      const r = await valider(vue.id, 77_700);
      vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "");
      expect(r).toEqual({ ok: true, verseCents: 11_100, attendCents: 66_600 });
      expect(await commissions()).toEqual([11_100]);
    });

    it("commande annulée avant la validation : rien", async () => {
      const v = await etalee([...TOT, null]);
      const { vue } = await vues();
      await avoir(v, 7);
      expect(await valider(vue.id, 33_300)).toMatchObject({ ok: false });
      await constater();
      expect(await valider(vue.id, 33_300)).toMatchObject({ ok: false });
      expect(await commissions()).toEqual([]);
    });
  });

  it("C6 : un brouillon programmé réenregistré sans changement n'est pas annoncé comme perdu", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PUBLICATION_PROGRAMMEE_ENABLED", "true");
    const programme = await import("@/features/apporteurs-reseau/challenge-publication-programmee");
    const console_ = await import("@/features/apporteurs-reseau/actions-challenges-console");
    const { creerBrouillon } = await import("@/features/apporteurs-reseau/challenge-donnees");
    const { validerSaisie } = await import("@/features/apporteurs-reseau/challenge-regles");
    const champs = {
      titre: "Challenge programmé",
      debutLe: "2031-03-01",
      finLe: "2031-03-31",
      paiementJusquAu: "2031-05-31",
      produit: "journee-ia",
      critere: "facturees_dans_la_periode",
      seuil: "2",
      primeHt: "111",
      reglement: "Règlement d'essai.",
    };
    const saisie = validerSaisie(champs);
    if (!saisie.ok) throw new Error(saisie.erreurs.join(" "));
    const id = await creerBrouillon(saisie.valeur, ADMIN);
    challenges.push(id);
    const c = await prisma.challengeApporteur.findUniqueOrThrow({ where: { id } });
    expect(
      await programme.programmerPublication({
        id,
        jour: "2031-02-10",
        auteur: ADMIN,
        accord: "accord d'essai",
        version: c.majAt.toISOString(),
        empreinte: await programme.empreinteProgrammee(c),
        aujourdhui: "2031-02-01",
        confirmeDejaCommence: false,
        confirmeAffiche: false,
      }),
    ).toEqual({ ok: true });
    const enregistrer = async (plus: Record<string, string>) => {
      const fd = new FormData();
      for (const [k, v] of Object.entries({ ...champs, ...plus, id })) fd.set(k, v);
      return console_.enregistrerBrouillonAction({ etat: "initial" } as never, fd).then(
        (r) => JSON.stringify(r),
        (e: { digest?: string }) => e.digest ?? String(e),
      );
    };
    expect(await enregistrer({})).toContain("retour=brouillon");
    expect(await enregistrer({ titre: "Challenge changé" })).toContain(
      "retour=programmation_a_refaire",
    );
  });
});
