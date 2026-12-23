import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LienVisibilite } from "../LienVisibilite";

describe("LienVisibilite (C10)", () => {
  it("pointe l'onglet demandé de l'écran Visibilité, avec son libellé", () => {
    const h = renderToStaticMarkup(
      <LienVisibilite adminPrefix="admin" onglet="equipe" texte="Pistes :" />,
    );
    expect(h).toContain('href="/fr/admin/content-gen/pilotage?onglet=equipe"');
    expect(h).toContain("Visibilité › Équipe");
    expect(h).toContain("Pistes :");
  });

  it("chaque onglet a un libellé", () => {
    for (const o of ["google", "ia-bing", "sante"] as const) {
      expect(renderToStaticMarkup(<LienVisibilite adminPrefix="x" onglet={o} texte="" />)).toMatch(
        /Visibilité › \S/,
      );
    }
  });
});
