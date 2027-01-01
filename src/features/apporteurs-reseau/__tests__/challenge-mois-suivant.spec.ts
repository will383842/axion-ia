// Le mois suivant sans challenge : à partir du 20, jour de Paris, selon la même lecture que les pages
// publiques. Montants inventés.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown> & { statut: string; debutLe: Date; finLe: Date };
const base = vi.hoisted(() => ({ lignes: [] as unknown[] }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: {
      findMany: async (a: {
        where: { statut: string; debutLe: { lte: Date }; finLe: { gte: Date } };
      }) => {
        if ((a.where as { niveau?: unknown }).niveau === "demarrage") return base.lignes;
        const w = a.where;
        return (base.lignes as Ligne[]).filter(
          (l) => l.statut === w.statut && l.debutLe <= w.debutLe.lte && l.finLe >= w.finLe.gte,
        );
      },
    },
  },
}));

import { moisSuivantSansChallenge } from "../challenge-mois-suivant";

const jour = (j: string) => new Date(`${j}T00:00:00.000Z`);
const ligne = (debut: string, fin: string, statut = "publie") => ({
  titre: "Essai",
  statut,
  produit: "journee-ia",
  critere: "facturees_dans_la_periode",
  seuil: 3,
  primeHtCents: 12_300,
  reglement: "Règlement d'essai.",
  debutLe: jour(debut),
  finLe: jour(fin),
  paiementJusquAu: null,
});
const le = (instant: string) => moisSuivantSansChallenge(new Date(instant));

beforeEach(() => {
  vi.stubEnv("APPORTEUR_CHALLENGES_PAGE_PUBLIQUE_ENABLED", "true");
  base.lignes = [];
});
afterEach(() => vi.unstubAllEnvs());

describe("moisSuivantSansChallenge", () => {
  it("ne dit rien le 19, et parle à partir du 20 à 0 h de Paris (hiver et été)", async () => {
    expect(await le("2027-01-19T22:59:00Z")).toBeNull();
    expect(await le("2027-01-19T23:00:00Z")).toBe("février");
    expect(await le("2027-07-19T21:59:00Z")).toBeNull();
    expect(await le("2027-07-19T22:00:00Z")).toBe("août");
    expect(await le("2027-01-31T12:00:00Z")).toBe("février");
  });
  it("passe de décembre à janvier", async () => {
    expect(await le("2026-12-20T12:00:00Z")).toBe("janvier");
    base.lignes = [ligne("2027-01-01", "2027-01-31")];
    expect(await le("2026-12-20T12:00:00Z")).toBeNull();
  });
  it("se tait quand un challenge publié couvre le 1er du mois suivant", async () => {
    base.lignes = [ligne("2027-02-01", "2027-02-28")];
    expect(await le("2027-01-25T12:00:00Z")).toBeNull();
    base.lignes = [ligne("2027-01-10", "2027-02-01")];
    expect(await le("2027-01-25T12:00:00Z")).toBeNull();
  });
  it("parle si rien ne couvre le 1er : brouillon, archivé, fini avant ou commencé après", async () => {
    base.lignes = [
      ligne("2027-02-01", "2027-02-28", "brouillon"),
      ligne("2027-02-01", "2027-02-28", "archive"),
      ligne("2027-01-01", "2027-01-31"),
      ligne("2027-02-02", "2027-02-28"),
    ];
    expect(await le("2027-01-25T12:00:00Z")).toBe("février");
  });
  it("se tait quand « Premiers pas » est ouvert le 1er du mois suivant", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const premiersPas = (departAuPlusTotLe: string, entrantsJusquAu: string) => ({
      ...ligne("2027-01-01", "2027-12-31"),
      niveau: "demarrage",
      dureeIndividuelleJours: 100,
      departAuPlusTotLe: jour(departAuPlusTotLe),
      entrantsJusquAu: jour(entrantsJusquAu),
    });
    base.lignes = [premiersPas("2027-02-01", "2027-06-30")];
    expect(await le("2027-01-20T12:00:00Z")).toBeNull();
    // Entrées closes avant le 1er : la carte reste.
    base.lignes = [premiersPas("2027-01-01", "2027-01-31")];
    expect(await le("2027-01-20T12:00:00Z")).toBe("février");
  });
  it("réglage éteint : rien", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PAGE_PUBLIQUE_ENABLED", "");
    expect(await le("2027-01-25T12:00:00Z")).toBeNull();
  });
});
