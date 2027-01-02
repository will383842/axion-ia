// Challenges d'apporteurs : lecture de l'annonce du mois suivant. Prisma est bouchonné et
// enregistre les arguments (même montage que `challenge-donnees.spec.ts`). Données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findMany: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: {
      findFirst: h.findFirst,
      findMany: h.findMany,
    },
  },
}));

import {
  lireAnnonceChallenge,
  lireReglementChallenge,
  listerReglementsPasses,
} from "../challenge-donnees";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const j = (s: string) => new Date(`${s}T00:00:00.000Z`);
const ligne = (o: Record<string, unknown> = {}) => ({
  id: ID,
  titre: "Challenge de test",
  produit: "journee-ia",
  seuil: 10,
  primeHtCents: 200_000,
  debutLe: j("2026-12-01"),
  finLe: j("2026-12-31"),
  paiementJusquAu: null,
  ...o,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("lireAnnonceChallenge : la fenêtre d'annonce commande la requête", () => {
  it.each([
    ["le 19", "2026-11-19"],
    ["le 1er du mois suivant", "2026-12-01"],
  ])("avant le 20 (%s) : null, sans requête", async (_n, aujourdhui) => {
    expect(await lireAnnonceChallenge(aujourdhui, null)).toBeNull();
    expect(h.findFirst).not.toHaveBeenCalled();
  });
  it("le 20 : le challenge publié du mois suivant, fenêtre et tri exacts", async () => {
    h.findFirst.mockResolvedValueOnce(ligne());
    const v = await lireAnnonceChallenge("2026-11-20", null);
    const a = h.findFirst.mock.calls[0]![0];
    expect(a.where).toEqual({
      statut: "publie",
      suspenduLe: null,
      debutLe: { gte: j("2026-12-01"), lte: j("2026-12-31") },
    });
    expect(a.orderBy).toEqual({ debutLe: "asc" });
    expect(Object.keys(a.select).sort()).toEqual([
      "affiche",
      "debutLe",
      "finLe",
      "id",
      "paiementJusquAu",
      "primeHtCents",
      "produit",
      // Texte publié : dit seulement si la clause de non-cumul y figure, jamais rendu à l'écran.
      "reglement",
      "reserveApresId",
      "seuil",
      "suspenduLe",
      "titre",
    ]);
    // Conversion identique à `lireEncartChallenge` : des jours « AAAA-MM-JJ », rien d'autre.
    expect(v).toEqual({
      nonCumulAuReglement: false,
      id: ID,
      titre: "Challenge de test",
      produit: "journee-ia",
      seuil: 10,
      primeHtCents: 200_000,
      debutLe: "2026-12-01",
      finLe: "2026-12-31",
      paiementJusquAu: null,
      affiche: null,
    });
  });
  it("le 20 décembre : la fenêtre vise janvier de l'année suivante", async () => {
    h.findFirst.mockResolvedValueOnce(null);
    await lireAnnonceChallenge("2026-12-20", null);
    expect(h.findFirst.mock.calls[0]![0].where.debutLe).toEqual({
      gte: j("2027-01-01"),
      lte: j("2027-01-31"),
    });
  });
  it("un paiement jusqu'au est converti comme dans l'encart", async () => {
    h.findFirst.mockResolvedValueOnce(ligne({ paiementJusquAu: j("2027-02-15") }));
    expect((await lireAnnonceChallenge("2026-11-20", null))?.paiementJusquAu).toBe("2027-02-15");
  });
  it("aucun challenge publié dans la fenêtre : null", async () => {
    h.findFirst.mockResolvedValueOnce(null);
    expect(await lireAnnonceChallenge("2026-11-20", null)).toBeNull();
  });
});

describe("lireReglementChallenge : un règlement annoncé est lisible (P1)", () => {
  const lisible = (o: Record<string, unknown> = {}) => ({
    titre: "Challenge de test",
    reglement: "Rien n'est attendu de vous.",
    debutLe: j("2027-01-01"),
    finLe: j("2027-01-31"),
    statut: "publie",
    publieAt: new Date("2026-12-10T10:00:00.000Z"),
    archiveAt: null,
    ...o,
  });
  it("publié, premier jour le 1er janvier, lu le 20 décembre : rendu", async () => {
    h.findFirst.mockResolvedValueOnce(lisible());
    expect(await lireReglementChallenge(ID, "2026-12-20")).toMatchObject({
      titre: "Challenge de test",
      debutLe: "2027-01-01",
      arreteLe: null,
    });
  });
  it("le même, lu le 19 décembre : introuvable", async () => {
    h.findFirst.mockResolvedValueOnce(lisible());
    expect(await lireReglementChallenge(ID, "2026-12-19")).toBeNull();
  });
  it("début le 15 janvier, lu le 5 janvier : le règlement reste lisible (aucune coupure)", async () => {
    h.findFirst.mockResolvedValueOnce(
      lisible({ debutLe: j("2027-01-15"), finLe: j("2027-01-31") }),
    );
    expect(await lireReglementChallenge(ID, "2027-01-05")).toMatchObject({ debutLe: "2027-01-15" });
  });
  it("brouillon : introuvable à toute date", async () => {
    for (const jour of ["2026-12-20", "2027-01-15"]) {
      h.findFirst.mockResolvedValueOnce(lisible({ statut: "brouillon", publieAt: null }));
      expect(await lireReglementChallenge(ID, jour)).toBeNull();
    }
  });
  it("archivé avant son début : introuvable", async () => {
    h.findFirst.mockResolvedValueOnce(
      lisible({ statut: "archive", archiveAt: new Date("2026-12-22T10:00:00.000Z") }),
    );
    expect(await lireReglementChallenge(ID, "2026-12-23")).toBeNull();
  });
});

describe("listerReglementsPasses : un challenge à venir n'est pas « passé » (P1)", () => {
  it("la requête garde le filtre sur le premier jour", async () => {
    h.findMany.mockResolvedValueOnce([]);
    await listerReglementsPasses("2026-12-20", null);
    expect(h.findMany.mock.calls[0]![0].where.debutLe).toEqual({ lte: j("2026-12-20") });
  });
});
