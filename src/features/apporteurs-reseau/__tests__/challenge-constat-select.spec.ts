// Le constat ne demande que les colonnes qu'il utilise : sur une base pas encore migrée, les nouvelles colonnes
// (annonce_*, affiche) feraient échouer la lecture (P2022) et bloqueraient le constat des primes.
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ appels: [] as unknown[] }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: {
      findMany: async (a: unknown) => {
        h.appels.push(a);
        return [];
      },
    },
  },
}));
vi.mock("../alerte-interne", () => ({ alerteInterne: async () => true }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { constaterChallenges } from "../challenge-constat";

describe("constat : lecture des challenges", () => {
  it("a un select limité aux champs utilisés, sans annonce_* ni affiche", async () => {
    await constaterChallenges(new Date("2027-02-01T08:00:00Z"));
    const a = h.appels[0] as { where: unknown; select?: Record<string, boolean> };
    expect(a.where).toEqual({
      statut: { in: ["publie", "archive"] },
      publieAt: { not: null },
    });
    expect(a.select).toBeDefined();
    const cles = Object.keys(a.select!);
    expect(cles.sort()).toEqual(
      [
        "archiveAt",
        "debutLe",
        "finLe",
        "id",
        "niveau",
        "paiementJusquAu",
        "reglement",
        "seuil",
        "statut",
        "suspenduLe",
      ].sort(),
    );
    expect(cles.some((k) => /annonce|affiche/i.test(k))).toBe(false);
  });
});
