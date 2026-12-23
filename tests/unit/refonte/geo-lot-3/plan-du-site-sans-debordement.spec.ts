/**
 * /fr/plan-du-site ne déborde plus au téléphone (audit GEO du 22/12/2026, S10 : 442 px de contenu pour 390).
 * Cause : la colonne implicite de la grille du héros prenait la largeur de la rangée de pastilles, qui ne revient pas à
 * la ligne. Corrigé par la PR 4435 ; mesuré le 22/12 dans Chromium à 320, 360 et 390 px (largeur du document = largeur
 * de l'écran). Ce test verrouille les trois règles qui tiennent la correction : sans elles, la page défile en largeur.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const CSS = readFileSync(
  resolve(__dirname, "../../../../public/refonte/pages/plan-du-site.css"),
  "utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");

/** Toutes les déclarations posées sur un sélecteur exact, hors requêtes de média (règles de base, téléphone d'abord). */
function declarations(selecteur: string): string {
  const horsMedia = CSS.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
  const echappe = selecteur.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [...horsMedia.matchAll(new RegExp(`(?:^|\\})\\s*${echappe}\\s*\\{([^}]*)\\}`, "g"))]
    .map((m) => m[1])
    .join(";");
}

describe("plan du site : rien ne déborde au téléphone", () => {
  it("la colonne de texte du héros est bornée : minmax(0, 1fr)", () => {
    expect(declarations(".p27 .pd-tx")).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    expect(declarations(".p27 .pd-tx")).toMatch(/min-width:\s*0/);
  });

  it("la rangée de pastilles défile dans sa boîte, sans élargir la page", () => {
    const d = declarations(".p27 .pd-sauts");
    expect(d).toMatch(/overflow-x:\s*auto/);
    expect(d).toMatch(/flex-wrap:\s*nowrap/);
    expect(d).toMatch(/max-width:\s*100%/);
    expect(d).toMatch(/min-width:\s*0/);
  });

  it("le bouton de recherche ne rétrécit pas et le champ peut rétrécir", () => {
    expect(declarations(".p27 .pd-ok")).toMatch(/flex:\s*none/);
    expect(declarations(".p27 .pd-champ input")).toMatch(/min-width:\s*0/);
  });
});
