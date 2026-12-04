// @vitest-environment node
import { describe, expect, it } from "vitest";
import { cheminsVuesIndexables } from "@/lib/galerie/vues-indexables";
import { vueIndexable, hasUnknownFilter } from "@/app/[locale]/galerie/filtres";

describe("vues « voir tout » annoncées dans le plan du site d'images", () => {
  const chemins = cheminsVuesIndexables();

  it("couvre rubriques, huit tâches et douze régions", () => {
    expect(chemins.filter((c) => c.includes("&theme="))).toHaveLength(8);
    expect(chemins.filter((c) => c.includes("&region="))).toHaveLength(12);
    expect(chemins).toContain("?module=audits");
  });

  it("chaque vue annoncée est servie (pas de 404) et indexable ; aucune ne cite Grenoble", () => {
    for (const c of chemins) {
      const filters = Object.fromEntries(new URLSearchParams(c)) as Record<string, string>;
      expect(hasUnknownFilter(filters), c).toBe(false);
      expect(vueIndexable(filters), c).toBe(true);
      expect(c).not.toMatch(/grenobl/i);
    }
  });
});
