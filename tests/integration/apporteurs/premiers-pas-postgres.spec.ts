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

vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({ alerteInterne: async () => true }));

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
    await prisma.commissionApporteur.create({
      data: {
        apporteurId,
        factureId: facture.id,
        activite: "formation",
        factureHtCents: 100_000,
        montantCents: 1_000,
        statut: "due",
      },
    });
  };

  const franchir = (jour: string) => etapes.etapeConstatFranchissement(d(jour));
  const primes = (apporteurId: string) =>
    prisma.challengePrime.findMany({ where: { challengeId, apporteurId } });

  beforeAll(async () => {
    for (const n of ["PRIMES", "PALIERS"]) vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    ({ prisma } = await import("@/lib/prisma"));
    etapes = await import("@/features/apporteurs-reseau/challenge-premiers-pas");
    constat = await import("@/features/apporteurs-reseau/challenge-constat");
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
});
