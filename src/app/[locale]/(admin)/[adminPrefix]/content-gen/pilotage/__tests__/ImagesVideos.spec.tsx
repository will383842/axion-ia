import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ImagesVideos } from "../_v2/ImagesVideos";

const absent = {
  etat: "absent" as const,
  jusquAu: null,
  courant: null,
  precedent: null,
  pagesAvecAffichage: null,
};

describe("Images et vidéos (rendu)", () => {
  it("un type sans relevé est « indisponible », jamais 0 ; la limite de l'API est dite", () => {
    const h = renderToStaticMarkup(
      <ImagesVideos
        donnees={{
          types: [
            {
              type: "image",
              etat: "ok",
              jusquAu: "2026-12-20",
              courant: { clics: 4, impressions: 900 },
              precedent: null,
              pagesAvecAffichage: 12,
            },
            { type: "webMultimodal", ...absent },
          ],
          releves: [],
        }}
      />,
    );
    expect(h).toContain("20/12/2026");
    expect(h).toContain("900");
    expect(h).toContain("Google Lens");
    expect(h).toContain("indisponible");
    expect(h).toContain("ne donne pas le nombre d&#x27;images indexées");
  });

  it("illisible : le dit ; jamais un tableau de zéros", () => {
    const h = renderToStaticMarkup(<ImagesVideos donnees={null} />);
    expect(h).toContain("indisponibles");
    expect(h).not.toContain("<table");
  });
});
