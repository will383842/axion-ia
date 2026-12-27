import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TableauCriteres } from "../blocs/Tableau";

describe("tableau de critères au téléphone", () => {
  const html = renderToStaticMarkup(
    <TableauCriteres
      entetes={["La question", "Notre réponse", "L'autre offre"]}
      lignes={[["1. Quand ?", "Sous 30 jours", "À remplir"]]}
    />,
  );

  it("répète l'en-tête de colonne devant chaque réponse", () => {
    expect(html).toContain('data-entete="Notre réponse"');
    expect(html).toContain('data-entete="L&#x27;autre offre"');
  });

  it("reste un tableau pour les lecteurs d'écran, même affiché en fiches", () => {
    for (const r of ["table", "row", "columnheader", "rowheader", "cell"]) {
      expect(html).toContain(`role="${r}"`);
    }
  });

  it("aucun texte barré dans la feuille : illisible sur plusieurs lignes", () => {
    const css = readFileSync("public/refonte/pages/pages-apporteurs.css", "utf8");
    expect(css).not.toContain("line-through");
    expect(css).toContain("content: attr(data-entete)");
  });
});
