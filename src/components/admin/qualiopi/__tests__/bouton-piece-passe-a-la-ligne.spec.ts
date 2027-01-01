/**
 * Le libellé « … · génération du JJ/MM/AAAA — régénérer » sortait de sa carte : `.admin-button*` impose une seule ligne.
 * Chaque bouton de pièce porte donc `STYLE_BOUTON_PIECE`, seul moyen de l'emporter sur la feuille de la console.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { STYLE_BOUTON_PIECE } from "@/components/admin/qualiopi/style-bouton-piece";

const DOSSIER = join(process.cwd(), "src/components/admin/qualiopi");
const CLASSE = 'className={dejaGenereLe ? "admin-button-ghost" : "admin-button"}';

describe("boutons de pièce : le libellé long passe à la ligne", () => {
  it("le style permet plusieurs lignes", () => {
    expect(STYLE_BOUTON_PIECE.whiteSpace).toBe("normal");
  });

  it.each([
    ["DocumentsSection.tsx", 3],
    ["MandatOpcoButton.tsx", 1],
  ])("%s : chaque bouton concerné porte le style", (fichier, nombre) => {
    const suites = readFileSync(join(DOSSIER, fichier), "utf8").split(CLASSE).slice(1);
    expect(suites).toHaveLength(nombre);
    for (const suite of suites) {
      expect(suite.trimStart().startsWith("style={STYLE_BOUTON_PIECE}")).toBe(true);
    }
  });
});
