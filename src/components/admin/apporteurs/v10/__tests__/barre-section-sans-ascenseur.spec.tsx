/** La rangée d'onglets défile en largeur : un retrait posé sur ses éléments la ferait défiler en hauteur. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BarreSection } from "../BarreSection";

describe("barre de section", () => {
  it("aucun retrait négatif sur les éléments de la liste défilante", () => {
    const html = renderToStaticMarkup(
      <BarreSection
        base="/fr/x"
        resolution={
          {
            section: {
              libelle: "Essai",
              pages: [{ cle: "a", chemin: "/a", libelle: "Page A" }],
              autres: [{ cle: "b", chemin: "/b", libelle: "Page B" }],
            },
            page: null,
          } as never
        }
      />,
    );
    expect(html).toMatch(/<ul class="-mb-px [^"]*overflow-x-auto"><li><a/);
  });
});
