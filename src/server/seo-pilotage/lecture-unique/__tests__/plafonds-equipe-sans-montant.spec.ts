/** Dépôt public : plafonds-equipe.ts ne doit contenir aucun nombre écrit en dur. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { lirePlafondsEquipe } from "../plafonds-equipe";

const SRC = readFileSync(path.join(__dirname, "../plafonds-equipe.ts"), "utf8");
/** Code seul : commentaires retirés. */
const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\/\/.*$/gm, "")
  .replace(/\/\^[^/]*\$\//g, "/REGEX/");

describe("plafonds-equipe.ts : aucun montant en dur", () => {
  it("ne porte aucun littéral numérique hors 0 (comparaison avec zéro)", () => {
    const nombres = (CODE.match(/(?<![\w.])\d+(\.\d+)?/g) ?? []).filter((n) => n !== "0");
    expect(nombres).toEqual([]);
  });
  it("aucun commentaire ne contient de montant en dollars", () => {
    expect(SRC).not.toMatch(/\d\s*(\$|USD|dollars)/i);
  });
  it("sans variable d'environnement : aucun plafond", () => {
    expect(lirePlafondsEquipe({})).toEqual({
      passage: null,
      jour: null,
      semaine: null,
      mensuel: null,
    });
  });
});
