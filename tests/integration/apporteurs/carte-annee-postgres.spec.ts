/**
 * La « Carte de l'année » (lot 5-E4, R53) contre un vrai Postgres : trois niveaux constatés EN COURS de
 * période, chacun payé par son complément, et un remboursement entre deux niveaux. Seuils, montants et
 * personnes INVENTÉS. Simulés : le registre public, le contrat qui prévoit les primes, la session, les e-mails.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/carte-annee-postgres.spec.ts
 *
 * Sème ses propres lignes et les supprime. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ alertes: [] as string[] }));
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

const NIVEAUX = [
  [1, 2, 11_100],
  [2, 4, 33_300],
  [3, 7, 77_700],
] as const;

describe.skipIf(!jetable)("carte de l'année sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let actions: typeof import("@/features/apporteurs-reseau/actions-primes-console");
  let constat: typeof import("@/features/apporteurs-reseau/challenge-constat");
  const apporteurs: string[] = [];
  const clientId = randomUUID();
  const challenges: string[] = [];
  const challengeId = randomUUID();
  const mensuelId = randomUUID();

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

  /** Une commande de Journées IA, facturée et payée aux jours dits. Rend l'identifiant de sa commission. */
  const commande = async (
    apporteurId: string,
    journees: number,
    factureLe: string,
    payeLe: string = factureLe,
  ) => {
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
        dateValidite: new Date("2021-03-01"),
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
        emiseAt: new Date(`${factureLe}T10:00:00Z`),
        paidAt: new Date(`${payeLe}T12:00:00Z`),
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

  /** Le passage d'un jour de l'année, sur la Carte seule. */
  const constater = (jour: string) =>
    constat.constaterChallengesAvecEtat(new Date(`${jour}T07:00:00Z`), { challengeId });
  const primeDe = (apporteurId: string, id = challengeId) =>
    prisma.challengePrime.findFirstOrThrow({ where: { challengeId: id, apporteurId } });
  const valider = async (apporteurId: string) =>
    actions.validerPrime((await primeDe(apporteurId)).id, true);
  /** Les sommes encore dues ou versées, de la plus petite à la plus grande. */
  const montants = async (apporteurId: string) =>
    (
      await prisma.commissionApporteur.findMany({
        where: { apporteurId, activite: "prime_challenge", statut: { not: "annulee" } },
        orderBy: { montantCents: "asc" },
      })
    ).map((c) => c.montantCents);

  const creer = async (
    id: string,
    niveau: "annuel" | "mensuel" | "temps_fort",
    debut: string,
    fin: string,
  ) => {
    const regle = {
      titre: `Essai ${niveau}`,
      debutLe: debut,
      finLe: fin,
      paiementJusquAu: "2021-02-14",
      produit: "journee-ia" as const,
      critere: "facturees_dans_la_periode" as const,
      seuil: 2,
      primeHtCents: 11_100,
      reglement: "Règlement d'essai.",
    };
    challenges.push(id);
    await prisma.challengeApporteur.create({
      data: {
        ...regle,
        id,
        debutLe: new Date(debut),
        finLe: new Date(fin),
        paiementJusquAu: new Date(regle.paiementJusquAu),
        reglementSha256: empreinteChallenge(
          regle,
          NIVEAUX.map(([marche, seuil, montantHtCents]) => ({ marche, seuil, montantHtCents })),
        ),
        niveau,
        version: 1,
        statut: "publie",
        publieAt: new Date(debut),
      },
    });
    await prisma.challengePalier.createMany({
      data: NIVEAUX.map(([rang, seuilJournees, montantHtCents]) => ({
        challengeId: id,
        versionReglement: 1,
        rang,
        seuilJournees,
        montantHtCents,
        libelle: `Niveau ${rang}`,
      })),
    });
  };

  beforeAll(async () => {
    for (const n of ["CONSOLE", "PRIMES", "PALIERS"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    ({ prisma } = await import("@/lib/prisma"));
    actions = await import("@/features/apporteurs-reseau/actions-primes-console");
    constat = await import("@/features/apporteurs-reseau/challenge-constat");
    await prisma.client.create({
      data: {
        id: clientId,
        numero: `ESSAI-C-${clientId.slice(0, 18)}`,
        raisonSociale: "Client d'essai",
      },
    });
    await creer(challengeId, "annuel", "2020-01-01", "2020-12-31");
    await creer(mensuelId, "mensuel", "2020-03-01", "2020-03-31");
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
      await tx.$executeRaw`DELETE FROM apporteur_numeros_reserves WHERE apporteur_id = ANY(${apporteurs}::uuid[])`;
      await tx.$executeRaw`DELETE FROM pieces_autofacture_apporteur WHERE apporteur_id = ANY(${apporteurs}::uuid[])`;
    });
    await prisma.commissionApporteur.deleteMany({ where: { apporteurId: { in: apporteurs } } });
    await prisma.factureFormation.deleteMany({ where: { clientId } });
    await prisma.devis.deleteMany({ where: { clientId } });
    await prisma.client.deleteMany({ where: { id: clientId } });
    await prisma.apporteurReseau.deleteMany({ where: { id: { in: apporteurs } } });
    await prisma.$disconnect();
  });

  it("trois niveaux en cours d'année : chacun paie son complément, un remboursement entre deux", async () => {
    const a = await nouvelApporteur();
    await commande(a, 2, "2020-03-05", "2020-03-10");
    expect(await constater("2020-03-12")).toMatchObject({ creees: 1, interrompu: null });
    expect(await valider(a)).toEqual({ ok: true });
    expect(await montants(a)).toEqual([11_100]);

    const juillet = await commande(a, 2, "2020-07-01", "2020-07-05");
    expect((await constater("2020-07-10")).interrompu).toBeNull();
    expect(await valider(a)).toEqual({ ok: true });
    expect(await montants(a)).toEqual([11_100, 22_200]);

    // Remboursement avant tout virement, entre deux niveaux : le complément n'est plus dû, sans avoir.
    await prisma.commissionApporteur.update({
      where: { id: juillet },
      data: { statut: "annulee" },
    });
    expect((await constater("2020-08-01")).interrompu).toBeNull();
    expect(await montants(a)).toEqual([11_100]);
    expect(await primeDe(a)).toMatchObject({
      statut: "validee",
      palierRang: 1,
      montantHtCents: 11_100,
    });

    await commande(a, 2, "2020-09-01", "2020-09-05");
    expect((await constater("2020-09-10")).interrompu).toBeNull();
    expect(await valider(a)).toEqual({ ok: true });
    expect(await montants(a)).toEqual([11_100, 22_200]);

    await commande(a, 3, "2020-11-01", "2020-11-20");
    expect((await constater("2020-11-25")).interrompu).toBeNull();
    expect(await valider(a)).toEqual({ ok: true });
    expect(await montants(a)).toEqual([11_100, 22_200, 44_400]);
    expect(await primeDe(a)).toMatchObject({ palierRang: 3, montantHtCents: 77_700 });

    // Après la fin, le passage ne crée rien de plus.
    expect(await constater("2021-02-15")).toMatchObject({ creees: 0, interrompu: null });
    expect(await montants(a)).toEqual([11_100, 22_200, 44_400]);
  });

  it("tout remboursé en cours d'année : la reprise attend la fin, et la prime revit si le compte remonte", async () => {
    const c = await nouvelApporteur();
    const mars = await commande(c, 2, "2020-03-05");
    await constater("2020-03-12");
    expect(await valider(c)).toEqual({ ok: true });
    await prisma.commissionApporteur.update({ where: { id: mars }, data: { statut: "annulee" } });
    await constater("2020-04-01");
    const { id } = await primeDe(c);
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2020-04-02T10:00:00Z") });
    try {
      expect(await actions.confirmerReprisePrime(id, "remboursement")).toMatchObject({
        code: "reprise_periode_ouverte",
      });
    } finally {
      vi.useRealTimers();
    }
    expect((await primeDe(c)).statut).toBe("a_reprendre");
    await commande(c, 4, "2020-05-01");
    await constater("2020-05-10");
    expect(await valider(c)).toEqual({ ok: true });
    expect(await montants(c)).toEqual([11_100, 22_200]);
    expect(await primeDe(c)).toMatchObject({ statut: "validee", palierRang: 2 });
  });

  it("deux passages en même temps : une prime ; la même vente compte aussi pour le mois", async () => {
    const b = await nouvelApporteur();
    await commande(b, 2, "2020-03-05");
    await Promise.all([constater("2020-03-12"), constater("2020-03-12")]);
    await constat.constaterChallenges(new Date("2020-04-02T07:00:00Z"), { challengeId: mensuelId });
    expect(await prisma.challengePrime.count({ where: { challengeId, apporteurId: b } })).toBe(1);
    expect(await primeDe(b, mensuelId)).toMatchObject({ montantHtCents: 11_100 });
  });

  it("temps fort de trois mois : la prime naît au niveau atteint ; de deux mois : après la fin", async () => {
    const [long, court] = [randomUUID(), randomUUID()];
    await creer(long, "temps_fort", "2020-03-01", "2020-05-31");
    await creer(court, "temps_fort", "2020-07-01", "2020-08-31");
    const e = await nouvelApporteur();
    await commande(e, 2, "2020-03-05", "2020-03-10");
    await commande(e, 2, "2020-07-02", "2020-07-03");
    const passer = (id: string, jour: string) =>
      constat.constaterChallengesAvecEtat(new Date(`${jour}T07:00:00Z`), { challengeId: id });
    const nees = (id: string) =>
      prisma.challengePrime.count({ where: { challengeId: id, apporteurId: e } });
    await passer(long, "2020-03-12");
    expect(await nees(long)).toBe(1);
    await passer(court, "2020-07-10");
    expect(await nees(court)).toBe(0);
    await passer(court, "2020-09-01");
    expect(await nees(court)).toBe(1);
  });
});
