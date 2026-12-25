import { describe, expect, it } from "vitest";
import { detecterConstats } from "../detecter";

describe("detecterConstats", () => {
  it("signale une baisse de plus de 3 rangs, pas 3 pile ni une hausse", () => {
    const r = detecterConstats({
      positions: [
        { url: "https://exemple.test/a", requete: "requete a", avant: 7.4, apres: 11.9 },
        { url: "https://exemple.test/b", requete: "requete b", avant: 5, apres: 8 },
        { url: "https://exemple.test/c", requete: "requete c", avant: 9.2, apres: 4.1 },
      ],
    });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      type: "position_en_baisse",
      url: "https://exemple.test/a",
      gravite: "moyenne",
    });
  });

  it("grave une chute de plus de 10 rangs", () => {
    const r = detecterConstats({
      positions: [{ url: "https://exemple.test/a", requete: "q", avant: 6.3, apres: 23.7 }],
    });
    expect(r[0]?.gravite).toBe("haute");
  });

  it("signale les liens cassés, haute gravité pour une erreur 5xx", () => {
    const r = detecterConstats({
      liensCasses: [
        {
          urlSource: "https://source.test/x",
          urlCible: "https://exemple.test/vieux",
          codeHttp: 404,
        },
        {
          urlSource: "https://source.test/y",
          urlCible: "https://exemple.test/panne",
          codeHttp: 503,
        },
      ],
    });
    expect(r.map((c) => [c.url, c.gravite])).toEqual([
      ["https://exemple.test/panne", "haute"],
      ["https://exemple.test/vieux", "moyenne"],
    ]);
    expect(r[1]?.action_proposee).toContain("404");
  });

  it("signale un score mobile sous 50, pas 50 ni au-dessus", () => {
    const r = detecterConstats({
      pagesLentes: [
        { url: "https://exemple.test/lente", scoreMobile: 37 },
        { url: "https://exemple.test/limite", scoreMobile: 50 },
        { url: "https://exemple.test/vite", scoreMobile: 81 },
        { url: "https://exemple.test/tres-lente", scoreMobile: 23 },
      ],
    });
    expect(r.map((c) => [c.url, c.gravite])).toEqual([
      ["https://exemple.test/tres-lente", "haute"],
      ["https://exemple.test/lente", "moyenne"],
    ]);
  });

  it("signale les pages non indexées avec leur motif", () => {
    const r = detecterConstats({
      pagesNonIndexees: [{ url: "https://exemple.test/n", motif: "explorée, non indexée" }],
    });
    expect(r[0]).toMatchObject({ type: "page_non_indexee", url: "https://exemple.test/n" });
    expect(r[0]?.action_proposee).toContain("explorée, non indexée");
  });

  it("rend une liste vide sans entrée et ignore les valeurs non finies", () => {
    expect(detecterConstats({})).toEqual([]);
    expect(
      detecterConstats({
        pagesLentes: [{ url: "https://exemple.test/z", scoreMobile: Number.NaN }],
        positions: [{ url: "https://exemple.test/z", requete: "q", avant: Number.NaN, apres: 9 }],
      }),
    ).toEqual([]);
  });

  it("ne traite pas un code HTTP NaN ou inférieur à 400 comme une erreur", () => {
    const base = { urlSource: "https://source.test/x", urlCible: "https://exemple.test/ok" };
    expect(
      detecterConstats({
        liensCasses: [
          { ...base, codeHttp: Number.NaN },
          { ...base, codeHttp: 200 },
          { ...base, codeHttp: 301 },
          { ...base, codeHttp: 399 },
        ],
      }),
    ).toEqual([]);
    expect(detecterConstats({ liensCasses: [{ ...base, codeHttp: 400 }] })).toHaveLength(1);
  });
});
