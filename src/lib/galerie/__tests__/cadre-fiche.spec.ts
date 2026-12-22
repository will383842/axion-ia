import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  CADRE_LARGE,
  CADRE_TELEPHONE,
  taillesImageFiche,
  taillesVignetteFiche,
} from "../cadre-fiche";

const css = readFileSync("public/refonte/pages/galerie-fiche.css", "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);
const telephone = (tailles: string) => Number(/(\d+)vw$/.exec(tailles)?.[1]);

describe("cadre unique des pages d'image", () => {
  it("la feuille et le calcul de `sizes` portent les mêmes proportions", () => {
    const cadre = [...css.matchAll(/\.p27 \.gf-cadre \{[^}]*aspect-ratio: (\d+) \/ (\d+)/g)].map(
      (m) => [Number(m[1]), Number(m[2])],
    );
    expect(cadre).toEqual([
      [CADRE_TELEPHONE.l, CADRE_TELEPHONE.h],
      [CADRE_LARGE.l, CADRE_LARGE.h],
    ]);
    expect(css).toMatch(/\.gf-cadre--vignette \{[^}]*aspect-ratio: 1 \/ 1/);
  });
  it("image entière, sans rognage ni déformation, jamais agrandie au-delà de sa taille", () => {
    const img = /\.p27 \.gf-cadre img \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(img).toContain("object-fit: contain");
    expect(img).toContain("height: auto");
    expect(img).toContain("min(100cqw, 100cqh * var(--l) / var(--h), var(--l) * 1px)");
    expect(css).not.toContain("object-fit: cover");
  });
  it("`sizes` suit la largeur affichée : un portrait demande moins qu'une bannière", () => {
    expect(taillesImageFiche(1200, 630)).toBe(
      "(min-width: 1600px) 710px, (min-width: 1024px) 45vw, (min-width: 768px) 656px, (min-width: 640px) 91vw, (min-resolution: 2.5dppx) 58vw, 87vw",
    );
    expect(telephone(taillesImageFiche(1080, 1080))).toBe(87);
    expect(telephone(taillesImageFiche(1000, 1500))).toBe(58);
    expect(telephone(taillesVignetteFiche(1000, 1500))).toBeLessThan(
      telephone(taillesVignetteFiche(1200, 630)),
    );
  });
  it("ordinateur : l'image reste à l'écran (sticky), le texte s'ouvre sans clic ; téléphone : rien d'ouvert", () => {
    const large = css.slice(css.indexOf("@media (min-width: 1024px)"));
    expect(large).toMatch(/\.gf-fig \{[^}]*position: sticky/);
    expect(large).toMatch(/\.gf-pli::details-content[\s\S]*?content-visibility: visible/);
    expect(css.slice(0, css.indexOf("@media (min-width: 1024px)"))).not.toContain(
      "::details-content",
    );
  });
  it("dimensions absentes : pleine largeur, jamais NaN", () => {
    expect(taillesImageFiche(0, 0)).not.toContain("NaN");
    expect(telephone(taillesImageFiche(0, 0))).toBe(87);
  });
});
