/**
 * Relecture accessibilité de la page d'une image (fiche 62) : défauts mesurés dans Chromium, Firefox et WebKit.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FaqListe } from "@/components/pages-2027/socle/FaqListe";
import { texteFini } from "@/lib/galerie/typographie";

const feuille = (nom: string) =>
  readFileSync(join(process.cwd(), "public/refonte/pages", nom), "utf8");
const QUESTION = {
  q: "Dans quelles régions Axion-IA.com intervient-elle ?",
  r: "Partout en France.",
};

function resume(html: string): HTMLElement {
  const hote = document.createElement("div");
  hote.innerHTML = html;
  return hote.querySelector<HTMLElement>("summary")!;
}

describe("FAQ d'une image : la question reste une seule phrase", () => {
  it("n'a qu'un enfant dans le `summary` (en `flex`), même quand le nom de marque est mis en forme", () => {
    const s = resume(
      renderToStaticMarkup(<FaqListe id="f" questions={[QUESTION]} rendu={texteFini} />),
    );
    expect(s.childNodes).toHaveLength(1);
    expect(s.querySelector(".nw")?.textContent).toBe("Axion-IA.com");
    expect(s.textContent?.replace(/\u00a0/g, " ")).toBe(QUESTION.q);
  });

  it("garde le HTML des autres pages inchangé sans mise en forme", () => {
    const s = resume(renderToStaticMarkup(<FaqListe id="f" questions={[QUESTION]} />));
    expect(s.innerHTML).toBe(QUESTION.q);
  });

  it("ne laisse pas une question élargir la colonne", () => {
    expect(feuille("galerie-fiche.css")).toMatch(
      /\.gf-bloc \.p27-faq \{\s*grid-template-columns: minmax\(0, 1fr\);/,
    );
  });
});

describe("contrastes de la page d'une image", () => {
  it("écrit l'accent du titre replié en ivoire sur la carte brique (4,5:1 sous 24 px)", () => {
    expect(feuille("galerie-fiche.css")).toMatch(
      /@media \(max-width: 1023px\) \{\s*\.p27 \.gf-bloc--brique \.p27-acc \{\s*color: var\(--color-mocha-fg\);/,
    );
  });

  it("garde le repère plus ou moins en couleurs forcées", () => {
    expect(feuille("galerie-fiche.css")).toMatch(
      /@media \(forced-colors: active\) \{\s*\.p27 \.gf-pli > summary::after,[^{]*\.gf-bloc--brique \.gf-pli > summary::after \{\s*forced-color-adjust: none;/,
    );
  });
});

describe("texte agrandi à 200 % au téléphone", () => {
  it("le nom de marque peut alors passer à la ligne, au lieu de sortir de l'écran", () => {
    const css = feuille("galerie-fiche.css");
    expect(css).toMatch(
      /@container fiche \(max-width: 14em\) \{\s*\.p27 \.nw,\s*\.p27 \.gf-intro \.gf-sou \{\s*white-space: normal;/,
    );
    // Les deux parties de la page (la fiche, puis le bas de page) portent le conteneur que cette règle interroge.
    expect(css).toMatch(/\.gf-page \{[^}]*container: fiche \/ inline-size;/);
    expect(css).toMatch(/\.gf-bas \{[^}]*container: fiche \/ inline-size;/);
    // Images voisines, deux colonnes étroites : la marque y tient sur une ligne, ou se coupe dans sa colonne.
    expect(css).toMatch(
      /\.gf-voisine-t \.nw \{\s*display: inline-block;\s*max-width: 100%;\s*white-space: normal;/,
    );
  });
});
