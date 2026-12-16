import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Décision écrite du dirigeant (27/11) : le lien de l'espace est COUPÉ à la prise d'effet de la
// résiliation, comme avant PR 2508 — le verrou de source est donc INVERSÉ (le nom du fichier,
// figé, date de la règle d'avant).
// (Le comportement est aussi vérifié dans resiliation.spec.ts ; ici, le verrou de source.)
const src = readFileSync(join(__dirname, "..", "resiliation.ts"), "utf8");

describe("la résiliation révoque le lien à la prise d'effet", () => {
  it("versionLien est incrémentée dans resiliation.ts (mécanisme commun de révocation)", () => {
    expect(src).toMatch(/versionLien\s*:\s*\{\s*increment/);
  });
});
