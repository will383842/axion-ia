// Lot 5-D4 : la date d'annonce dépend de la durée (deux jours J-3, semaine J-7, sinon le 20), et
// l'annonce « À venir » montre TOUS les challenges annoncés quand les paliers sont allumés.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown>;
const h = vi.hoisted(() => ({ lignes: [] as Ligne[] }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: {
      findMany: async () => h.lignes,
      findFirst: async () => h.lignes[0] ?? null,
    },
    challengePalier: { findMany: async () => [], count: async () => 0 },
  },
}));

import { lireAnnonceChallenge } from "../challenge-donnees";
import { annonceAVenir, jourAnnonce } from "../challenge-regles";

const decidee = new Date("2027-01-10T10:00:00Z");

describe("jourAnnonce selon la durée", () => {
  it.each([
    ["deux jours", "2027-03-18", "2027-03-19", "2027-03-15"],
    ["un jour", "2027-03-18", "2027-03-18", "2027-03-15"],
    ["semaine", "2027-05-24", "2027-05-30", "2027-05-17"],
    ["cinq jours", "2027-05-24", "2027-05-28", "2027-05-17"],
    ["huit jours", "2027-05-24", "2027-05-31", "2027-04-20"],
    ["mois", "2027-03-01", "2027-03-31", "2027-02-20"],
  ])("%s", (_n, debutLe, finLe, attendu) => {
    expect(jourAnnonce({ debutLe, finLe, annonceDecideeAt: decidee })).toBe(attendu);
  });
  it("décidé après la date prévue : le jour de la décision", () => {
    const tard = new Date("2027-03-17T10:00:00Z");
    expect(
      jourAnnonce({ debutLe: "2027-03-18", finLe: "2027-03-19", annonceDecideeAt: tard }),
    ).toBe("2027-03-17");
  });
  it("« À venir » : du jour d'annonce à la veille du premier jour, publié seulement", () => {
    const c = { statut: "publie" as const, debutLe: "2027-03-18", finLe: "2027-03-19" };
    expect(annonceAVenir(c, "2027-03-14")).toBe(false);
    expect(annonceAVenir(c, "2027-03-15")).toBe(true);
    expect(annonceAVenir(c, "2027-03-17")).toBe(true);
    expect(annonceAVenir(c, "2027-03-18")).toBe(false);
    expect(annonceAVenir({ ...c, statut: "brouillon" }, "2027-03-15")).toBe(false);
  });
});

const ligne = (id: string, debut: string, fin: string): Ligne => ({
  id,
  statut: "publie",
  titre: id,
  produit: "journee-ia",
  seuil: 3,
  primeHtCents: 1_000,
  paiementJusquAu: null,
  affiche: null,
  reglement: "Règlement.",
  debutLe: new Date(`${debut}T00:00:00Z`),
  finLe: new Date(`${fin}T00:00:00Z`),
});

describe("annonce « À venir » avec plusieurs challenges", () => {
  beforeEach(() => {
    h.lignes = [
      ligne("temps-fort", "2027-03-18", "2027-03-19"),
      ligne("avril", "2027-04-01", "2027-04-30"),
    ];
  });
  afterEach(() => {
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
  });

  it("paliers allumés : le temps fort du mois en cours est annoncé à J-3", async () => {
    process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
    expect((await lireAnnonceChallenge("2027-03-15", null))?.id).toBe("temps-fort");
    expect(await lireAnnonceChallenge("2027-03-14", null)).toBeNull();
  });
  it("paliers allumés : les deux annoncés le même jour sont tous là", async () => {
    process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
    h.lignes = [
      ligne("avril", "2027-04-01", "2027-04-30"),
      ligne("avril-fort", "2027-04-05", "2027-04-06"),
    ];
    const v = await lireAnnonceChallenge("2027-04-02", null);
    expect(v?.id).toBe("avril-fort");
    const v2 = await lireAnnonceChallenge("2027-03-25", null);
    expect(v2?.id).toBe("avril");
    expect(v2?.suivants).toBeUndefined();
    h.lignes = [
      ligne("avril", "2027-04-01", "2027-04-30"),
      ligne("avril-bis", "2027-04-10", "2027-04-30"),
    ];
    const v3 = await lireAnnonceChallenge("2027-03-25", null);
    expect([v3?.id, ...(v3?.suivants ?? []).map((s) => s.id)]).toEqual(["avril", "avril-bis"]);
  });
  it("paliers éteints : comme avant, avant le 20 rien, et un seul challenge", async () => {
    expect(await lireAnnonceChallenge("2027-03-15", null)).toBeNull();
    h.lignes = [ligne("avril", "2027-04-01", "2027-04-30")];
    const v = await lireAnnonceChallenge("2027-03-25", null);
    expect(v?.id).toBe("avril");
    expect(v?.suivants).toBeUndefined();
  });
});
