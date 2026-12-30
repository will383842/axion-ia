import { describe, expect, it } from "vitest";

import { SUJETS_JOURNEE_IA } from "@/features/console-contenus/campagnes/sujets-journee-ia";
import { problemesTitres } from "../titres-regles";

describe("sujets proposés pour la Journée IA", () => {
  it("dix sujets conformes, sans doublon, sans ETI, ni prix, ni promesse de gain", () => {
    expect(SUJETS_JOURNEE_IA).toHaveLength(10);
    expect(problemesTitres(SUJETS_JOURNEE_IA)).toEqual([]);
    for (const s of SUJETS_JOURNEE_IA) {
      expect(s).not.toMatch(/\bETI\b|€|euros|gain|garant|marge|économi/i);
    }
  });
});
