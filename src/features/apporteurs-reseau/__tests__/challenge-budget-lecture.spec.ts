// Budget des primes : la LECTURE des ventes (avoirs, facture refaite, commande mixte, dossier d'essai),
// de la base simulée jusqu'aux chiffres affichés. Montants inventés.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;
const h = vi.hoisted(() => ({
  commissions: [] as Record<string, unknown>[],
  factures: [] as Record<string, unknown>[],
  devis: [] as Record<string, unknown>[],
}));

vi.mock("@/lib/prisma", () => {
  /** Les seuls filtres de cette lecture ; tout autre filtre fait échouer le test. */
  const garde = (l: Ligne, where: Ligne = {}): boolean =>
    Object.entries(where).every(([k, v]) => {
      const lu = l[k] ?? null;
      if (v === null || typeof v !== "object") return lu === v;
      const { in: dans, notIn, ...reste } = v as { in?: unknown[]; notIn?: unknown[] };
      if (Object.keys(reste).length > 0) throw new Error(`filtre non simulé : ${k}`);
      return (!dans || dans.includes(lu)) && (!notIn || !notIn.includes(lu));
    });
  const table = (lire: () => Ligne[]) => ({
    findMany: async (a: { where?: Ligne } = {}) => lire().filter((l) => garde(l, a.where)),
  });
  const vide = { findMany: async () => [] };
  return {
    prisma: {
      commissionApporteur: table(() => h.commissions),
      factureFormation: table(() => h.factures),
      devis: table(() => h.devis),
      challengePrime: vide,
      challengeEnveloppe: vide,
      challengeReglage: {
        findMany: async () => [
          {
            cle: "cout_production_journee_cents",
            valeur: 30_000,
            modifieLe: null,
            modifiePar: null,
          },
        ],
      },
    },
  };
});
vi.mock("../dossiers-essai-lecture", () => ({
  idsDossiersEssai: async (ids: string[]) => new Set(ids.filter((i) => i === "essai")),
}));

import { lireBudgetChallenges } from "../challenge-budget";

const JOURNEE = {
  designation: "Journée IA",
  offreCode: "journee-ia",
  quantite: 1,
  prixUnitaireHtCents: 100_000,
};
const AUDIT = { designation: "Audit", quantite: 1, prixUnitaireHtCents: 50_000 };
const mars = new Date("2027-03-05T10:00:00Z");

const devis = (id: string, lignes: { quantite: number; prixUnitaireHtCents: number }[]) =>
  h.devis.push({
    id,
    journeeIa: true,
    lignes,
    montantTotalHtCents: lignes.reduce((s, l) => s + l.quantite * l.prixUnitaireHtCents, 0),
  });
const facture = (id: string, devisId: string | null, ht: number, p: Ligne = {}) =>
  h.factures.push({
    id,
    devisId,
    statut: "payee",
    avoirDeId: null,
    montantHtCents: ht,
    emiseAt: mars,
    paidAt: mars,
    ...p,
  });
const avoir = (de: string, ht: number) =>
  facture(`av-${de}`, null, -ht, { avoirDeId: de, statut: "emise", paidAt: null });
const commission = (factureId: string, montantCents: number, p: Ligne = {}) =>
  h.commissions.push({
    id: `c-${factureId}`,
    apporteurId: "a1",
    factureId,
    activite: "formation",
    palier: null,
    statut: "versee",
    parrainage: false,
    montantCents,
    creeAt: mars,
    ...p,
  });
const lus = async () => (await lireBudgetChallenges(2027)).chiffres;

beforeEach(() => {
  h.commissions = [];
  h.factures = [];
  h.devis = [];
});

describe("budget : l'encaissé est l'argent gardé", () => {
  it("un avoir baisse l'encaissé, même émis après la commission", async () => {
    devis("d1", [JOURNEE]);
    facture("f1", "d1", 100_000);
    avoir("f1", 40_000);
    commission("f1", 12_000);
    expect(await lus()).toMatchObject({
      encaisseHtCents: 60_000,
      nbJournees: 1,
      margeParJourneeCents: 18_000,
    });
  });

  it("facture remboursée puis refaite sous le même devis : une vente, une Journée", async () => {
    devis("d1", [JOURNEE]);
    facture("f1", "d1", 100_000);
    avoir("f1", 100_000);
    facture("f2", "d1", 100_000);
    commission("f1", 20_000);
    commission("r1", -20_000, {
      activite: "reprise",
      palier: "reprise-de:c-f1",
      statut: "reprise",
    });
    commission("f2", 20_000);
    expect(await lus()).toMatchObject({
      encaisseHtCents: 100_000,
      apporteursCents: 20_000,
      nbJournees: 1,
      margeParJourneeCents: 50_000,
    });
  });

  it("acompte et solde font une vente ; une facture pas encore payée n'est pas encaissée", async () => {
    devis("d1", [JOURNEE]);
    facture("f1", "d1", 30_000);
    facture("f2", "d1", 70_000);
    facture("f3", "d1", 25_000, { statut: "emise", paidAt: null });
    commission("f2", 20_000);
    expect(await lus()).toMatchObject({ encaisseHtCents: 100_000, nbJournees: 1 });
  });

  it("commande mixte : seule la part hors Journée est complémentaire", async () => {
    devis("d1", [JOURNEE, AUDIT]);
    facture("f1", "d1", 150_000);
    commission("f1", 30_000);
    expect(await lus()).toMatchObject({
      encaisseHtCents: 150_000,
      complementairesHtCents: 50_000,
      margeParJourneeCents: 50_000,
    });
  });

  it("un dossier d'essai ne compte ni en vente, ni en commission, ni en prime", async () => {
    devis("d1", [JOURNEE]);
    facture("f1", "d1", 100_000);
    commission("f1", 20_000, { apporteurId: "essai" });
    commission("p1", 6_000, { apporteurId: "essai", activite: "prime_challenge" });
    expect(await lus()).toMatchObject({ encaisseHtCents: 0, primesCents: 0, apporteursCents: 0 });
  });
});
