// Lot 3-A : les montants des cartes viennent des totaux figés, avoirs déduits à part. Montants inventés.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Ligne = {
  apporteurId: string;
  autofactureNumero: string;
  avoirNumero: string | null;
  statut: string;
  verseeAt?: Date | null;
};
const base = vi.hoisted(() => ({
  lignes: [] as unknown[],
  pieces: [] as { numero: string; apporteurId: string; totalHtCents: number | null }[],
}));
const findMany = vi.hoisted(() =>
  vi.fn(
    async ({ where }: { where: { apporteurId: string; autofactureNumero: { in: string[] } } }) =>
      (base.lignes as Ligne[]).filter(
        (l) =>
          l.apporteurId === where.apporteurId &&
          where.autofactureNumero.in.includes(l.autofactureNumero) &&
          l.avoirNumero !== null &&
          l.statut !== "annulee",
      ),
  ),
);
vi.mock("@/lib/prisma", () => ({ prisma: { commissionApporteur: { findMany } } }));
vi.mock("@/features/apporteurs-reseau/tva-pieces", () => ({
  piecesFigees: async (numeros: string[], apporteurId: string) =>
    new Map(
      base.pieces
        .filter((p) => numeros.includes(p.numero) && p.apporteurId === apporteurId)
        .map((p) => [p.numero, p]),
    ),
}));

import type { PieceVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import { lireMontantsPieces } from "../montants-pieces";

const F = "AXI-APP-2026-0101";
const A = "AXI-APP-2026-0102";
const facture: PieceVue = { numero: F, genre: "facture", le: new Date("2026-11-18") };
const avoir: PieceVue = { numero: A, genre: "avoir", le: null };
const reprise = (o: Partial<Ligne> = {}): Ligne => ({
  apporteurId: "a",
  autofactureNumero: F,
  avoirNumero: A,
  statut: "reprise",
  ...o,
});
const figee = (numero: string, totalHtCents: number | null, apporteurId = "a") => ({
  numero,
  apporteurId,
  totalHtCents,
});

beforeEach(() => {
  findMany.mockClear();
  base.lignes = [reprise()];
  base.pieces = [figee(F, 50_000), figee(A, 20_000)];
});

describe("facture de 500 avec 200 d'avoir", () => {
  const attendu = { genre: "facture", htCents: 50_000, avoirsHtCents: 20_000, netHtCents: 30_000 };

  it.each([
    ["avant le virement", null],
    ["après le virement", new Date("2026-12-05")],
  ])("%s : net 300, avoir à part", async (_n, verseeAt) => {
    base.lignes = [reprise({ verseeAt })];
    const m = await lireMontantsPieces("a", [facture, avoir]);
    expect(m.get(F)).toEqual(attendu);
    expect(m.get(A)).toEqual({ genre: "avoir", htCents: 20_000 });
  });

  it("plusieurs lignes d'un même avoir : compté une fois", async () => {
    base.lignes = [reprise(), reprise()];
    expect((await lireMontantsPieces("a", [facture])).get(F)).toEqual(attendu);
  });

  it("avoir absent de la liste (parrainage) : quand même déduit", async () => {
    expect((await lireMontantsPieces("a", [facture])).get(F)).toEqual(attendu);
  });
});

describe("à défaut, rien", () => {
  it("total de la facture absent", async () => {
    base.pieces = [figee(F, null), figee(A, 20_000)];
    expect((await lireMontantsPieces("a", [facture])).has(F)).toBe(false);
  });
  it("total d'un avoir absent : pas de montant de facture non plus", async () => {
    base.pieces = [figee(F, 50_000)];
    expect((await lireMontantsPieces("a", [facture])).has(F)).toBe(false);
  });
  it("aucune pièce : aucune lecture", async () => {
    await lireMontantsPieces("a", []);
    expect(findMany).not.toHaveBeenCalled();
  });
});

describe("deux apporteurs", () => {
  it("chaque lecture porte l'identifiant ; aucun ne reçoit les montants de l'autre", async () => {
    base.pieces = [figee(F, 50_000), figee(A, 20_000)];
    expect((await lireMontantsPieces("b", [facture, avoir])).size).toBe(0);
    expect(findMany.mock.calls[0]?.[0].where.apporteurId).toBe("b");
    // Un avoir d'un autre rattaché au même numéro ne se déduit pas.
    base.lignes = [reprise({ apporteurId: "b" })];
    expect((await lireMontantsPieces("a", [facture])).get(F)).toMatchObject({ avoirsHtCents: 0 });
  });
});
