import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const script = readFileSync(
  join(__dirname, "..", "..", "..", "..", "scripts", "equipe", "mesurer-texte-propre.ts"),
  "utf8",
);

describe("GAB-00 · la page simulée par la mesure ne dit pas « indépendant »", () => {
  it("aucun « indépendant(e) » dans les textes simulés (jamais côté entreprises)", () => {
    expect(script).not.toMatch(/ind[ée]pendant/i);
  });

  it("le statut est dit une seule fois, discrètement, en bas de page", () => {
    const n = script.split("exercent sous leur propre statut professionnel").length - 1;
    expect(n).toBe(1);
  });
});
