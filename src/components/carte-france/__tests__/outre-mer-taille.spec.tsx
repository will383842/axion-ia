// Noms d'outre-mer du cartouche : 16 px au moins, au téléphone comme sur PC (e2e « texte sous 16 px »).
// Le nom portait `text-base`, mais la feuille de la carte le ramenait à 13 px (`.cfu-om li span`).
// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CarteFranceUnique } from "../CarteFranceUnique";
import { CSS_SCENE } from "../scene-css";

const NOMS = ["Guadeloupe", "Martinique", "Guyane", "La Réunion", "Mayotte"];

afterEach(cleanup);

/** Règles `sélecteur{déclarations}` de la feuille qui visent le cartouche d'outre-mer. */
const reglesOutreMer = Array.from(CSS_SCENE.matchAll(/([^{}]+)\{([^{}]*)\}/g))
  .map((m) => ({ selecteur: m[1]!.trim(), corps: m[2]! }))
  .filter((r) => r.selecteur.includes("cfu-om"));

describe("noms d'outre-mer : jamais sous 16 px", () => {
  for (const usage of ["reference", "collaborateurs"] as const) {
    it(`carte « ${usage} » : chaque nom est en text-base, sans classe plus petite, et peut passer à la ligne`, () => {
      const { container } = render(
        usage === "reference" ? (
          <CarteFranceUnique usage="reference" />
        ) : (
          <CarteFranceUnique usage="collaborateurs" fiches={[]} />
        ),
      );
      const noms = Array.from(container.querySelectorAll(".cfu-om .cfu-om-nom"));
      expect(noms.map((n) => n.textContent)).toEqual(NOMS);
      for (const n of noms) {
        const classes = Array.from(n.classList);
        expect(classes).toEqual(
          expect.arrayContaining(["text-base", "break-words", "hyphens-auto"]),
        );
        expect(classes.filter((c) => /(?:^|:)(?:text-(?:xs|sm|\[)|scale-)/.test(c))).toEqual([]);
      }
    });
  }

  it("la feuille de la carte ne réduit pas le nom : 1rem, aucune taille plus petite ni mise à l'échelle", () => {
    const nom = reglesOutreMer.find((r) => r.selecteur === ".cfu-om .cfu-om-nom");
    expect(nom?.corps).toContain("font-size:1rem");
    // Largeur bornée à la colonne : sans elle, le mot long déborde au lieu de passer à la ligne.
    expect(nom?.corps).toContain("width:100%");
    expect(nom?.corps).toContain("hyphens:auto");
    for (const { selecteur, corps } of reglesOutreMer) {
      for (const [, taille] of corps.matchAll(/font-size:([^;]+)/g))
        expect(taille, selecteur).toBe("1rem");
      expect(corps, selecteur).not.toMatch(/(?:^|;)(?:font|zoom|scale|transform):/);
    }
  });
});
