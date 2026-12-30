/**
 * Premier écran de l'accueil : rien ne bouge pendant que le HTML arrive par morceaux. Deux causes mesurées d'un
 * décalage de mise en page : la « colline » posée en ::after au bas d'une section encore incomplète, et le visuel,
 * affiché au-dessus du bouton sous 900 px mais écrit après lui, qui le repoussait en arrivant.
 */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const lire = (chemin: string) => readFileSync(chemin, "utf8");
const css = lire("public/refonte/pages/accueil.css");

describe("accueil : premier écran sans décalage", () => {
  it("la colline est le dernier élément de la section, pas un pseudo-élément", () => {
    expect(css).not.toMatch(/\.p27 \.hx::(after|before)/);
    expect(css).toContain(".p27 .hx-arc{position:absolute;");
    expect(lire("src/app/[locale]/_v2027/Corps.tsx")).toMatch(
      /<i className="hx-arc" aria-hidden="true"><\/i>\s*<\/section>/,
    );
  });

  it("sous 900 px, la rangée du visuel est réservée avant son arrivée, aux mêmes largeurs que .hx-vis", () => {
    expect(css).toContain(".p27 .hx-vis{order:2;position:relative;width:min(100%,330px)");
    expect(css).toContain(".p27 .hx-vis{width:min(100%,440px)}");
    for (const largeur of ["330px", "440px"]) {
      expect(css).toContain(
        `minmax(calc(min(100vw - 2*var(--pad-h),${largeur})*400/390 + 30px),auto)`,
      );
    }
    expect(css).toMatch(/\.p27 \.hx-vis\{grid-row:3\}\s*\.p27 \.hx-act\{grid-row:4\}/);
    expect(css).toContain("aspect-ratio:390/400");
    expect(css).toContain("margin-bottom:30px}");
  });

  it("à 380 px et moins, la réservation suit le visuel réduit", () => {
    expect(css).toContain(".p27 .hx-vis{width:min(100%,276px);margin-bottom:26px}");
    expect(css).toContain("minmax(calc(min(100vw - 2*var(--pad-h),276px)*400/390 + 26px),auto)");
  });
});
