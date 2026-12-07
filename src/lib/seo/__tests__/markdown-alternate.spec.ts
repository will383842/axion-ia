import { describe, expect, it } from "vitest";
import { lienMarkdownAutorise, paliersIndexable } from "../markdown-alternate";

describe("H3 : Markdown seulement pour les pages indexables", () => {
  it("tier 1 : autorisé, dans les deux écritures", () => {
    expect(paliersIndexable("tier-1-indexable")).toBe(true);
    expect(paliersIndexable("tier_1_indexable")).toBe(true);
  });
  it("tier 2, tier 3, absent : refusé", () => {
    for (const p of [
      "tier-2-noindex-follow",
      "tier_2_noindex_follow",
      "tier_3_noindex_nofollow",
      "",
      null,
      undefined,
    ]) {
      expect(paliersIndexable(p)).toBe(false);
    }
  });
  it("le lien suit l'indexabilité de la page", () => {
    expect(lienMarkdownAutorise(true)).toBe(true);
    expect(lienMarkdownAutorise(false)).toBe(false);
  });
});
