// Corrections E, point 1 : le contour des champs de l'espace à 3 pour 1 au moins (jeton `border-border-field`,
// 2 px), sans toucher à la recherche de l'annuaire (autre équipe).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/apporteur/espace-apporteur.css", "utf8");
const globals = readFileSync("src/app/globals.css", "utf8");

const jeton = (nom: string) => new RegExp(`${nom}: (#[0-9a-f]{6});`).exec(globals)![1]!;
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a: string, b: string) => {
  const [h, l] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (h + 0.05) / (l + 0.05);
};

/** La règle CSS (sélecteur, corps) dont le corps porte la déclaration. */
const regle = (declaration: string) => {
  const fin = css.indexOf(declaration);
  if (fin < 0) return { selecteur: "", corps: "" };
  const ouvre = css.lastIndexOf("{", fin);
  const debut = Math.max(css.lastIndexOf("}", ouvre), css.lastIndexOf("*/", ouvre));
  return {
    selecteur: css.slice(debut + 1, ouvre),
    corps: css.slice(ouvre + 1, css.indexOf("}", ouvre)),
  };
};

describe("contour des champs de l'espace", () => {
  it("le jeton tient 3 pour 1 sur le papier et sur le fond", () => {
    for (const fond of ["--color-paper", "--color-bg"])
      expect(contraste(jeton("--color-border-field"), jeton(fond))).toBeGreaterThanOrEqual(3);
  });

  it("2 px, au jeton des champs, sur les saisies, listes et zones de texte du nouvel espace", () => {
    const largeur = regle("border-width: 2px;\n  border-style: solid;");
    expect(largeur.selecteur).toContain("body[data-espace-v10]");
    expect(largeur.selecteur).toContain("textarea");
    const couleur = regle("border-color: var(--color-border-field);");
    expect(couleur.selecteur).toContain("body[data-espace-v10]");
    // La couleur du focus reste celle du champ.
    expect(couleur.selecteur).toContain(":not(:focus,");
  });

  it("la recherche de l'annuaire est laissée telle quelle", () => {
    for (const d of [
      "border-width: 2px;\n  border-style",
      "border-color: var(--color-border-field)",
    ])
      expect(regle(d).selecteur).toContain('form:has(select[name="departement"])');
  });

  it("la charte dit le bouton principal de l'espace apporteur", () => {
    const charte = readFileSync("docs/charte/CHARTE-AXION-IA-COM.md", "utf8");
    expect(charte).toContain(
      "Espace apporteur : le bouton principal reste safran à texte encre (maquettes validées le 02/01/2027).",
    );
  });
});
