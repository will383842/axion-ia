import { describe, expect, it } from "vitest";

import { lireIndexation } from "../indexation";

const ligne = (chemin: string, couverture = "Crawled - currently not indexed") => ({
  chemin,
  verdict: "NEUTRAL",
  couverture,
  canoniqueGoogle: null,
  canoniqueDeclaree: null,
});

describe("cause et correction : anciennes adresses sans /fr/ qui redirigent", () => {
  it("écartées sur preuve ; les autres pages restent au diagnostic", async () => {
    const lignes = [
      ligne("/facebook/merci"), // redirection déclarée
      ligne("/page-inventee-a", "Page with redirect"), // dit par Google
      ligne("/page-inventee-b"), // même page connue sous /fr
      ligne("/fr/page-inventee-b"),
      ligne("/page-inventee-c"), // aucune preuve
    ];
    const r = await lireIndexation({
      prisma: { gscInspection: { findMany: async () => lignes } } as never,
      redis: { hgetall: async () => ({}) },
    });
    expect(r!.diagnostics!.map((d) => d.chemin)).toEqual([
      "/fr/page-inventee-b",
      "/page-inventee-c",
    ]);
  });
});
