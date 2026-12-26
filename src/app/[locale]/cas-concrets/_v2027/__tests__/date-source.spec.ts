/** Date de parution d'un chiffre public : complète ou non, jamais de jour inventé. */
import { describe, expect, it } from "vitest";

import { dateLisible } from "@/app/[locale]/cas-concrets/_v2027/textes";
import { enrichiParId, idsEnrichis } from "@/lib/cas-concrets/chargeur-enrichis";

describe("date de parution d'une source", () => {
  it.each([
    ["2026-09-24", "24 septembre 2026"],
    ["2026-09-01", "1er septembre 2026"],
    ["2026-09", "septembre 2026"],
    ["2026", "2026"],
  ])("%s se lit « %s »", (iso, attendu) => {
    expect(dateLisible(iso)).toBe(attendu);
  });

  it("aucun chiffre public livré ne rend une date illisible", () => {
    for (const id of idsEnrichis()) {
      const e = enrichiParId(id)!;
      if (!e.chiffre_public) continue;
      expect(dateLisible(e.chiffre_public.publie_le), e.id).not.toMatch(/undefined|NaN/);
    }
  });
});
