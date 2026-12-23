/** La carte « Cumul de l'année » compte tous les apporteurs, pas les seuls relevés du dernier mois. */
import { describe, expect, it, vi } from "vitest";

const base = vi.hoisted(() => ({ prisma: {} as Record<string, unknown> }));
vi.mock("@/lib/prisma", () => base);

import { lireVueStatistiques } from "../statistiques";

type Ligne = Record<string, unknown>;

/** Évalue le sous-ensemble de `where` utilisé par les agrégats (égalité, gte, lt, not, OR). */
function correspond(ligne: Ligne, where: Ligne): boolean {
  return Object.entries(where).every(([cle, v]) => {
    if (cle === "OR") return (v as Ligne[]).some((w) => correspond(ligne, w));
    const x = ligne[cle] as never;
    if (v === null || typeof v !== "object") return x === v;
    const f = v as { not?: unknown; gte?: Date; lt?: Date };
    if ("not" in f) return x !== f.not;
    return x !== null && x >= (f.gte as never) && x < (f.lt as never);
  });
}
const agregat = (lignes: Ligne[], champ: string) => async (arg: { where: Ligne }) => ({
  _sum: {
    [champ]: lignes
      .filter((l) => correspond(l, arg.where))
      .reduce((s, l) => s + (l[champ] as number), 0),
  },
});

const facturee = (montantCents: number, emise: string | null, majAt = emise) => ({
  montantCents,
  statut: "due",
  autofactureNumero: "A",
  avoirNumero: null,
  autofactureEmiseAt: emise ? new Date(`${emise}T10:00:00Z`) : null,
  majAt: new Date(`${majAt}T10:00:00Z`),
});

async function vue(commissions: Ligne[], avoirs: Ligne[] = []) {
  const somme = {
    periode: "2026-11",
    _count: { _all: 1 },
    // Le seul relevé du mois : celui de l'apporteur signé (500).
    _sum: { facturesHtCents: 50_000, cumulAnneeHtCents: 50_000 },
  };
  Object.assign(base.prisma, {
    releveMensuelApporteur: {
      groupBy: async (a: { by: string[] }) => (a.by.length === 1 ? [somme] : []),
      count: async () => 1,
    },
    apporteurReseau: { count: async () => 1 },
    commissionApporteur: { aggregate: agregat(commissions, "montantCents") },
    pieceAutofactureApporteur: {
      findMany: async (arg: { where: Ligne }) => avoirs.filter((l) => correspond(l, arg.where)),
    },
  });
  return lireVueStatistiques(new Date("2026-12-05T10:00:00Z"));
}
const carte = async (commissions: Ligne[], avoirs: Ligne[] = []) =>
  (await vue(commissions, avoirs)).cartes.cumulAnneeHtCents;

describe("carte : cumul de l'année", () => {
  it("résilié 1 000 en février et signé 500 ce mois-ci : 1 500", async () => {
    expect(await carte([facturee(100_000, "2026-02-10"), facturee(50_000, "2026-11-10")])).toBe(
      150_000,
    );
  });

  it("factures moins avoirs ; repli sur majAt ; rien d'avant janvier ni d'après la coupure", async () => {
    const avoir = {
      genre: "avoir",
      totalHtCents: 20_000,
      emiseAt: new Date("2026-03-01T10:00:00Z"),
    };
    expect(
      await carte(
        [
          facturee(100_000, null, "2026-02-10"),
          facturee(7_000, "2025-12-10"),
          facturee(9_000, "2026-12-02"),
        ],
        [avoir],
      ),
    ).toBe(80_000);
  });
});

describe("série mensuelle : mois non préparé", () => {
  it("une facture sans date d'émission est comptée à son mois de mise à jour (comme le cumul)", async () => {
    const { serie } = await vue([facturee(100_000, null, "2026-02-10")]);
    expect(serie.find((p) => p.periode === "2026-02")?.facturesHtCents).toBe(100_000);
  });
});
