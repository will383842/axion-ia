/**
 * Démarche concrète (case_study_local) : réglages propres du générateur Phase 8.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { minMotsPourType, typesSourcesInternes } from "../v7-phase8-shared";

describe("démarche concrète : réglages du générateur", () => {
  it("exige 1 500 mots pour case_study_local, 1 200 pour les autres types", () => {
    expect(minMotsPourType("case_study_local")).toBe(1500);
    expect(minMotsPourType("vs_comparator")).toBe(1200);
  });

  it("n'injecte pas les cas (case_study) comme sources internes de la démarche concrète", () => {
    expect(typesSourcesInternes("case_study_local")).not.toContain("case_study");
    expect(typesSourcesInternes("vs_comparator")).toContain("case_study");
  });

  it("le prompt demande un lien <a href> pour chaque source, pas « ou le nom »", () => {
    const src = readFileSync(join(__dirname, "..", "v7-phase8-generators.ts"), "utf8");
    expect(src).toContain("chacune avec un lien <a href>");
    expect(src).not.toContain("lien ou nom de la source");
  });
});
