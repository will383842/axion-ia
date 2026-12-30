// Défauts relevés à l'écran sur la fiche d'une campagne.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  "src/app/[locale]/(admin)/[adminPrefix]/content-gen/coverage/[id]/_v2/CoverageDetailV2.tsx",
  "utf8",
);

describe("fiche d'une campagne", () => {
  it("nomme en français l'audience par défaut (et non « default »)", () => {
    expect(source).toContain('if (cle === "default") return "Audience par défaut";');
  });

  it("laisse ses boutons passer à la ligne au lieu d'élargir la page", () => {
    expect(source).toMatch(/<AdminPageHeader[\s\S]{0,200}titreSurPlusieursLignes/);
  });
});
