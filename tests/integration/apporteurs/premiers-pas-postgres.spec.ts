/**
 * « Premiers pas » contre un vrai Postgres (lot 5-E2) : prime créée au niveau atteint, une seule fois même à
 * deux passages en même temps, montée de niveau, et les deux bornes de la période. Montants INVENTÉS.
 *
 *   DATABASE_URL=postgresql://…/axion_test pnpm exec vitest run --config vitest.integration.config.ts tests/integration/apporteurs/premiers-pas-postgres.spec.ts
 *
 * Sème ses propres lignes. Sans `DATABASE_URL` jetable, il est sauté.
 */
import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: "super_admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/avoir-client", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/avoir-client")>()),
  prevenirAjustement: vi.fn(),
  prevenirRetenue: vi.fn(),
}));
const h = vi.hoisted(() => ({ alertes: [] as string[], signalees: [] as string[] }));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: async (a: { code: string; cibleId: string }) => {
    h.alertes.push(a.code);
    if (a.code === "challenge_niveau_regagne") h.signalees.push(a.cibleId);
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

const NIVEAUX = [
  [1, 1, 1_100],
  [2, 2, 3_300],
] as const;

// Une année propre à ce fichier : les ventes des autres essais n'y tombent pas.
const d = (j: string) => new Date(`${j}T00:00:00Z`);

describe.skipIf(!jetable)("premiers pas sur Postgres réel", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let etapes: typeof import("@/features/apporteurs-reseau/challenge-premiers-pas");
  let constat: typeof import("@/features/apporteurs-reseau/challenge-constat");
  let actions: typeof import("@/features/apporteurs-reseau/actions-primes-console");
  const clientId = randomUUID();
  const challengeId = randomUUID();
  const apporteurs: string[] = [];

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
        signeParSocieteAt: new Date("2033-03-01T10:00:00Z"),
      },
    });
    return id;
  };

  /** Une Journée IA facturée et payée ce jour-là. */
  const journee = async (apporteurId: string, jour: string) => {
    const lignes = [
      { offreCode: "journee-ia", designation: "Journée IA", quantite: 1, prixUnitaireHtCents: 100 },
    ];
    const suffixe = randomUUID().slice(0, 18);
    const devis = await prisma.devis.create({
      data: {
        numero: `ESSAI-D-${suffixe}`,
        clientId,
        lignes,
        montantTotalHtCents: 100_000,
        mentionTva: "TVA 20 %",
        dateValidite: d("2033-12-01"),
        journeeIa: true,
      },
    });
    const facture = await prisma.factureFormation.create({
      data: {
        numero: `ESSAI-F-${suffixe}`,
        clientId,
        devisId: devis.id,
        lignes,
        montantHtCents: 100_000,
        statut: "payee",
        emiseAt: new Date(`${jour}T10:00:00Z`),
        paidAt: new Date(`${jour}T12:00:00Z`),
        activite: "audit",
        destinataire: "entreprise",
        destinataireNom: "Société d'essai",
        montantTvaCents: 20_000,
        montantTtcCents: 120_000,
        tvaExoneree: false,
        regimeTva: "assujetti",
      },
    });
    const commission = await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: facture.id,
        activite: "formation",
        factureHtCents: 100_000,
        montantCents: 1_000,
        statut: "due",
      },
    });
    return commission.id;
  };

  const franchir = (jour: string) => etapes.etapeConstatFranchissement(d(jour));
  const primes = (apporteurId: string) =>
    prisma.challengePrime.findMany({ where: { challengeId, apporteurId } });

  beforeAll(async () => {
    for (const n of ["CONSOLE", "PRIMES", "PALIERS"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    ({ prisma } = await import("@/lib/prisma"));
    etapes = await import("@/features/apporteurs-reseau/challenge-premiers-pas");
    constat = await import("@/features/apporteurs-reseau/challenge-constat");
    actions = await import("@/features/apporteurs-reseau/actions-primes-console");
    await prisma.client.create({
      data: {
        id: clientId,
        numero: `ESSAI-C-${clientId.slice(0, 18)}`,
        raisonSociale: "Client d'essai",
      },
    });
    const regle = {
      titre: "Premiers pas d'essai",
      debutLe: "2033-03-01",
      finLe: "2033-12-31",
      paiementJusquAu: "2034-02-14",
      produit: "journee-ia" as const,
      critere: "facturees_dans_la_periode" as const,
      seuil: 1,
      primeHtCents: 1_100,
      reglement: "Règlement d'essai.",
    };
    await prisma.challengeApporteur.create({
      data: {
        ...regle,
        id: challengeId,
        debutLe: d(regle.debutLe),
        finLe: d(regle.finLe),
        paiementJusquAu: d(regle.paiementJusquAu),
        reglementSha256: empreinteChallenge(
          regle,
          NIVEAUX.map(([marche, seuil, montantHtCents]) => ({ marche, seuil, montantHtCents })),
        ),
        niveau: "demarrage",
        version: 1,
        dureeIndividuelleJours: 120,
        departAuPlusTotLe: d("2033-03-01"),
        statut: "publie",
        publieAt: d("2033-03-01"),
      },
    });
    await prisma.challengePalier.createMany({
      data: NIVEAUX.map(([rang, seuilJournees, montantHtCents]) => ({
        challengeId,
        versionReglement: 1,
        rang,
        seuilJournees,
        montantHtCents,
        libelle: `Palier ${rang}`,
      })),
    });
  });

  afterAll(async () => {
    await prisma.commissionApporteur.updateMany({
      where: { apporteurId: { in: apporteurs } },
      data: { statut: "annulee" },
    });
    await prisma.challengeApporteur.update({
      where: { id: challengeId },
      data: { statut: "archive", publieAt: null },
    });
    await prisma.$disconnect();
    vi.unstubAllEnvs();
  });

  it("créée au niveau atteint, une seule fois à deux passages en même temps, puis montée", async () => {
    const a = await nouvelApporteur();
    await journee(a, "2033-03-10");
    await Promise.all([franchir("2033-03-11"), franchir("2033-03-11")]);
    expect(await primes(a)).toMatchObject([
      {
        statut: "a_valider",
        palierRang: 1,
        montantHtCents: 1_100,
        fenetreDebutLe: d("2033-03-01"),
        fenetreFinLe: d("2033-06-29"),
        fenetrePaiementJusquAu: d("2033-08-13"),
      },
    ]);
    await journee(a, "2033-03-12");
    await constat.constaterChallenges(d("2033-03-13"), { challengeId });
    await franchir("2033-03-13");
    expect(await primes(a)).toMatchObject([{ palierRang: 2, montantHtCents: 3_300 }]);
  });

  it("lu pour la carte de la personne seulement ; tu dans l'encart commun, même à plusieurs", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true");
    const donnees = await import("@/features/apporteurs-reseau/challenge-donnees");
    const jour = "2033-04-10";
    expect(await donnees.lireAfficheChallenge(challengeId, jour)).toBeNull();
    expect(await donnees.lireAfficheChallenge(challengeId, jour, false, true)).toMatchObject({
      id: challengeId,
      niveaux: [{ seuil: 1 }, { seuil: 2 }],
    });
    const c = await prisma.challengeApporteur.findUniqueOrThrow({ where: { id: challengeId } });
    // Un second démarrage en cours : la position dans la liste ne doit rien rouvrir.
    const second = randomUUID();
    await prisma.challengeApporteur.create({
      data: {
        id: second,
        titre: "Second essai",
        debutLe: c.debutLe,
        finLe: c.finLe,
        paiementJusquAu: c.paiementJusquAu,
        produit: c.produit,
        critere: c.critere,
        seuil: c.seuil,
        primeHtCents: c.primeHtCents,
        reglement: c.reglement,
        niveau: "demarrage",
        version: 1,
        dureeIndividuelleJours: 120,
        departAuPlusTotLe: c.departAuPlusTotLe,
        statut: "publie",
        publieAt: c.publieAt,
      },
    });
    await prisma.challengePalier.create({
      data: {
        challengeId: second,
        versionReglement: 1,
        rang: 1,
        seuilJournees: c.seuil,
        montantHtCents: c.primeHtCents,
        libelle: "Palier 1",
      },
    });
    try {
      expect(await donnees.lireEncartChallenge(jour, null)).toBeNull();
    } finally {
      await prisma.challengePalier.deleteMany({ where: { challengeId: second } });
      await prisma.challengeApporteur.update({
        where: { id: second },
        data: { statut: "archive", publieAt: null },
      });
    }
  });

  it("le 29/06 compte, le 30/06 ne compte pas", async () => {
    const dedans = await nouvelApporteur();
    const dehors = await nouvelApporteur();
    await journee(dedans, "2033-06-29");
    await journee(dehors, "2033-06-30");
    for (const jour of ["2033-06-29", "2033-06-30", "2033-07-01"]) {
      await constat.constaterChallenges(d(jour), { challengeId });
      await franchir(jour);
    }
    expect(await primes(dedans)).toHaveLength(1);
    expect(await primes(dehors)).toHaveLength(0);
  });

  it("remboursé, reprise confirmée, puis de nouvelles Journées : la prime n'est pas perdue", async () => {
    const a = await nouvelApporteur();
    const premiere = await journee(a, "2033-03-10");
    await franchir("2033-03-11");
    const { id } = (await primes(a))[0]!;
    const au = (j: string) =>
      vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${j}T10:00:00Z`) });
    try {
      au("2033-03-12");
      expect(await actions.validerPrime(id, true)).toEqual({ ok: true });
      await prisma.commissionApporteur.update({
        where: { id: premiere },
        data: { statut: "annulee" },
      });
      await constat.constaterChallenges(d("2033-04-01"), { challengeId });
      expect((await primes(a))[0]!.statut).toBe("a_reprendre");
      au("2033-04-02");
      expect(await actions.confirmerReprisePrime(id, "remboursement")).toMatchObject({
        code: "reprise_periode_ouverte",
      });
      await journee(a, "2033-05-01");
      await journee(a, "2033-05-02");
      await constat.constaterChallenges(d("2033-05-10"), { challengeId });
      await franchir("2033-05-10");
      au("2033-05-11");
      expect(await actions.validerPrime(id, true)).toEqual({ ok: true });
    } finally {
      vi.useRealTimers();
    }
    expect(await primes(a)).toMatchObject([
      { statut: "validee", palierRang: 2, montantHtCents: 3_300 },
    ]);
  });

  it("période finie : la reprise se confirme ; un niveau atteint ensuite est signalé", async () => {
    const a = await nouvelApporteur();
    const premiere = await journee(a, "2033-04-10");
    await franchir("2033-04-11");
    const { id } = (await primes(a))[0]!;
    try {
      vi.useFakeTimers({ toFake: ["Date"], now: new Date("2033-04-12T10:00:00Z") });
      expect(await actions.validerPrime(id, true)).toEqual({ ok: true });
      await prisma.commissionApporteur.update({
        where: { id: premiere },
        data: { statut: "annulee" },
      });
      await constat.constaterChallenges(d("2033-05-01"), { challengeId });
      vi.setSystemTime(new Date("2034-06-01T10:00:00Z"));
      expect(await actions.confirmerReprisePrime(id, "remboursement")).toMatchObject({ ok: true });
    } finally {
      vi.useRealTimers();
    }
    // Des Journées de la période, constatées après la décision : rien n'est rouvert, l'équipe est prévenue.
    await journee(a, "2033-05-02");
    await journee(a, "2033-05-03");
    h.alertes.length = 0;
    await franchir("2033-05-10");
    expect(h.alertes).toContain("challenge_niveau_regagne");
    expect(await primes(a)).toMatchObject([{ statut: "reprise" }]);
  });

  it("refusée pendant la période : le niveau refusé ne se signale pas, un niveau plus haut payé après la fin si", async () => {
    const a = await nouvelApporteur();
    await journee(a, "2033-04-10");
    await franchir("2033-04-11");
    const { id } = (await primes(a))[0]!;
    expect(await actions.refuserPrime(id, "Motif d'essai")).toEqual({ ok: true });
    h.signalees.length = 0;
    await franchir("2033-04-12");
    expect(h.signalees).not.toContain(id);
    await journee(a, "2033-05-02");
    await journee(a, "2033-05-03");
    const fin = (await primes(a))[0]!.fenetreFinLe!;
    const apres = new Date(fin.getTime() + 2 * 86_400_000);
    await constat.constaterChallenges(apres, { challengeId });
    expect(h.signalees).toContain(id);
    expect(await primes(a)).toMatchObject([{ statut: "refusee", palierRang: 1 }]);
  });
  it("arrêté le 15/04 : payé avant compte, payé après ne compte pas", async () => {
    const avant = await nouvelApporteur();
    const apres = await nouvelApporteur();
    const mixte = await nouvelApporteur();
    await journee(avant, "2033-04-10");
    await journee(apres, "2033-04-20");
    await journee(mixte, "2033-04-10");
    await journee(mixte, "2033-04-20");
    await prisma.challengeApporteur.update({
      where: { id: challengeId },
      data: { suspenduLe: new Date("2033-04-15T09:00:00Z") },
    });
    await franchir("2033-04-21");
    await constat.constaterChallenges(d("2033-04-21"), { challengeId });
    expect(await primes(avant)).toMatchObject([{ palierRang: 1, montantHtCents: 1_100 }]);
    expect(await primes(apres)).toHaveLength(0);
    expect(await primes(mixte)).toMatchObject([{ palierRang: 1, montantHtCents: 1_100 }]);
  });
});
