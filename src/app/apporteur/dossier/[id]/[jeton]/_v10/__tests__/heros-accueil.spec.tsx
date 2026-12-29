import { readFileSync } from "node:fs";

// La tête de l'accueil : les piles de pièces laissent la place à la courbe ; la photo mène à « Ma photo ».
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { HerosAccueil } from "../accueil/HerosAccueil";
import { TEXTES_CADRE } from "../textes-v10/cadre";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const contexte = {
  mode: "apporteur",
  id: ID,
  jeton: "j",
  base: `/apporteur/dossier/${ID}/j`,
} as const;
const rendre = (courbe: boolean) =>
  renderToStaticMarkup(
    <HerosAccueil prenom="Lea" contexte={contexte} courbe={courbe}>
      <p>activité</p>
    </HerosAccueil>,
  );

describe("tête de l'accueil", () => {
  it("sans courbe : les piles de pièces ; avec la courbe : aucune", () => {
    expect(rendre(false)).toContain("sb-decor-pieces");
    expect(rendre(true)).not.toContain("sb-decor-pieces");
  });

  it("la photo de la tête est un lien vers « Ma photo »", () => {
    const html = rendre(false);
    expect(html).toContain(`href="${contexte.base}/photo"`);
    expect(html).toContain(`aria-label="${TEXTES_CADRE.maPhoto}"`);
  });
});

describe("les piles de pièces ne passent jamais sous le texte", () => {
  it("sur grand écran, tout bloc qui les porte garde leur place à droite", () => {
    const css = readFileSync("src/app/apporteur/espace-apporteur.css", "utf8");
    expect(css).toMatch(/\.sb-bloc:has\(> \.sb-decor-pieces\) \{\s*padding-right: 13rem;/);
  });
});
