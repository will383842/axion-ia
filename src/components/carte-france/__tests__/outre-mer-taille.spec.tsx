// Noms d'outre-mer du cartouche : 16 px au moins, au téléphone comme sur PC (e2e « texte sous 16 px »).
// Le nom portait `text-base`, mais la feuille de la carte le ramenait à 13 px (`.cfu-om li span`).
// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CSS_CARTE_PERSONNES } from "@/components/equipe/hub-maquette/carte-personnes-css";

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

  // Mesure à l'écran, page par page : `tests/e2e/carte-partout-la-meme.spec.ts`. Ici, le calcul de la feuille.
  it("chaque colonne garde la place du mot le plus long, à toute largeur de carte (288 à 1280 px)", () => {
    // « Guadeloupe », Manrope 600 à 16 px : 92,9 px mesurés, 96,2 px quand le navigateur cale chaque lettre au pixel
    // (rendu de la CI, `--font-render-hinting=full`). Marge comprise.
    const PLACE_MINIMALE = 101;
    const [base = "", p340 = "", p600 = "", p900 = ""] = CSS_SCENE.split(
      /@container cfu \(min-width:(?:340|600|900)px\)/,
    );
    const colonnes = (css: string) =>
      Number(css.match(/\.cfu-om>ul\{[^}]*repeat\((\d),minmax\(0,1fr\)\)/)?.[1]);
    expect([base, p340, p600, p900].map(colonnes)).toEqual([2, 3, 5, 3]);
    for (let carte = 288; carte <= 1280; carte++) {
      const [bloc, place] =
        carte >= 900
          ? [p900, Math.min(carte * 0.38 - 28, 336)]
          : carte >= 600
            ? [p600, Math.min(carte - 64, 560)]
            : [carte >= 340 ? p340 : base, Math.min(carte - 24, 560)];
      const n = colonnes(bloc);
      expect((place - (n - 1) * 4) / n, `carte de ${carte} px`).toBeGreaterThanOrEqual(
        PLACE_MINIMALE,
      );
    }
  });

  it("la petite fiche d'outre-mer suit les mêmes paliers de colonnes", () => {
    const paliers = Array.from(
      CSS_CARTE_PERSONNES.matchAll(
        /(?:min-width:(\d+)px\)\{)?\.cpers \.cpers-om \.pt\.omr\{--px:var\(--pc(\d),50\)\}/g,
      ),
      (m) => [m[1] ?? "0", m[2]],
    );
    expect(paliers).toEqual([
      ["0", "2"],
      ["340", "3"],
      ["600", "5"],
      ["900", "3"],
    ]);
  });
});
