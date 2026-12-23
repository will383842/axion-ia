// @vitest-environment node

/**
 * Carte « Cumul » et série directe : un avoir sans total figé (rattrapage) est lu sur ses
 * commissions. Montants fictifs.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const base = vi.hoisted(() => ({
  prepare: true,
  factures: 0,
  pieces: [] as Array<{ numero: string; totalHtCents: number | null }>,
  lignes: [] as Array<{ avoirNumero: string; montantCents: number; statut: string }>,
}));

vi.mock("@/lib/prisma", () => {
  const dansMois = ({ gte, lt }: { gte: Date; lt: Date }) => {
    const emise = new Date("2026-11-10T10:00:00Z");
    return emise >= gte && emise < lt;
  };
  return {
    prisma: {
      releveMensuelApporteur: {
        groupBy: async ({ by }: { by: string[] }) =>
          by.length === 1 && base.prepare
            ? [{ periode: "2026-11", _count: { _all: 1 }, _sum: {} }]
            : [],
        count: async () => 0,
      },
      apporteurReseau: { count: async () => 0 },
      commissionApporteur: {
        aggregate: async () => ({ _sum: { montantCents: base.factures } }),
        findMany: async ({
          where,
        }: {
          where: { avoirNumero: { in: string[] }; statut: { not: string } };
        }) =>
          base.lignes.filter(
            (l) => where.avoirNumero.in.includes(l.avoirNumero) && l.statut !== where.statut.not,
          ),
      },
      pieceAutofactureApporteur: {
        findMany: async ({ where }: { where: { emiseAt: { gte: Date; lt: Date } } }) =>
          dansMois(where.emiseAt) ? base.pieces : [],
      },
    },
  };
});

import { lireVueStatistiques } from "../statistiques";

const lire = () => lireVueStatistiques(new Date("2026-12-02T10:00:00Z"));
const ligne = (avoirNumero: string, montantCents: number, statut = "reprise") => ({
  avoirNumero,
  montantCents,
  statut,
});

beforeEach(() => {
  base.prepare = true;
  base.factures = 10_000;
  base.pieces = [{ numero: "AV-1", totalHtCents: null }];
  base.lignes = [ligne("AV-1", -300), ligne("AV-1", -200), ligne("AV-1", -900, "annulee")];
});

describe("cumul de l'année", () => {
  it("avoir sans total : somme des valeurs absolues de ses commissions non annulées", async () => {
    expect((await lire()).cartes.cumulAnneeHtCents).toBe(9_500);
  });

  it("avoirs avec et sans total mêlés", async () => {
    base.pieces.push({ numero: "AV-2", totalHtCents: -400 });
    base.lignes.push(ligne("AV-2", -400));
    expect((await lire()).cartes.cumulAnneeHtCents).toBe(9_100);
  });

  it("mois non préparé : carte vide, la série directe applique la même règle", async () => {
    base.prepare = false;
    const { cartes, serie } = await lire();
    expect(cartes.cumulAnneeHtCents).toBeNull();
    expect(serie.at(-1)).toMatchObject({ source: "direct", avoirsHtCents: 500 });
  });
});
