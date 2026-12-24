/**
 * Deux défauts relevés à l'écran : sur /fr/faq, un même sujet portait deux noms (tuiles et index) ; sur /fr/presse, la
 * vignette « Journée IA en santé » montrait un titre coupé et une bande vide.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CorpsHub2027 } from "../../../src/app/[locale]/faq/_v2027/CorpsHub";
import { THEMES } from "../../../src/app/[locale]/faq/_v2027/donnees-2027";
import { FichesGalerie2027 } from "../../../src/app/[locale]/presse/_v2027/PhotosFondateur";
import { getFaqCategory } from "@/content/faq-categories";
import { LIENS_FICHES_PRESSE } from "@/content/photos-fondateur-pages";

const NOM = "Mise en place de l’IA";

describe("/fr/faq : un seul nom par sujet", () => {
  const html = renderToStaticMarkup(<CorpsHub2027 />);
  const tuiles = [...html.matchAll(/<b>([^<]+)<\/b><small>/g)].map((x) => x[1]);
  const index = [...html.matchAll(/<span>([^<]+)<\/span><span class="fq-k">/g)].map((x) => x[1]);

  it("« Choisissez votre sujet » et « Toutes les questions » affichent les mêmes noms", () => {
    expect(tuiles).toHaveLength(THEMES.length);
    expect(index).toEqual(tuiles);
    expect(index).toContain(NOM);
    expect(index).not.toContain("Implémentation");
  });

  it("la table des catégories porte le même nom ; slug et libellé anglais inchangés", () => {
    const c = getFaqCategory("implementation");
    expect(c?.labelFr).toBe(NOM);
    expect(c?.labelEn).toBe("Implementation");
  });
});

describe("/fr/presse : vignettes des fiches de la galerie", () => {
  const css = readFileSync(resolve(process.cwd(), "public/refonte/pages/presse.css"), "utf8");

  it("chaque image est dans le même cadre carré, qui coupe ce qui dépasse", () => {
    const html = renderToStaticMarkup(<FichesGalerie2027 />);
    expect(html.match(/<span class="pr-vig"><img /g)).toHaveLength(LIENS_FICHES_PRESSE.length);
    expect(css).toMatch(/\.pr-fiches \.pr-vig \{[^}]*aspect-ratio: 1;[^}]*overflow: hidden;/);
  });

  it("le visuel « Journée IA en santé » est cadré sur sa photo, sans titre ni bande vide", () => {
    const fiche = LIENS_FICHES_PRESSE.find((l) => l.vignette.includes("journee-ia-sante"))!;
    const regle = css.match(/img\[src\*="journee-ia-sante"\] \{([^}]*)\}/)![1]!;
    const y = Number(regle.match(/object-position: 50% ([\d.]+)%/)![1]) / 100;
    const origine = Number(regle.match(/transform-origin: 50% ([\d.]+)%/)![1]) / 100;
    const zoom = Number(regle.match(/scale\(([\d.]+)\)/)![1]);
    // Lignes du fichier (hauteur 400) réellement visibles dans le cadre carré.
    const cote = fiche.largeur;
    const visible = cote / zoom;
    const haut = (fiche.hauteur - cote) * y + (cote - visible) * origine;
    // La photo occupe les lignes 118 à 316 (mesuré sur le fichier).
    expect(haut).toBeGreaterThanOrEqual(118);
    expect(haut + visible).toBeLessThanOrEqual(316);
  });
});
