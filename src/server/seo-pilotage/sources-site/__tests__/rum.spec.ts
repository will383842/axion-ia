import { describe, expect, it } from "vitest";

import { agregerParGabarit, lireRum, p75 } from "../rum";

const serie = (pageType: string | null | undefined, metric: string, valeurs: number[]) =>
  valeurs.map((value) => ({ pageType, metric, value }));

describe("agregerParGabarit", () => {
  it("calcule le p75 exact par gabarit et par métrique (jeu fixe)", () => {
    // 8 valeurs triées : rang ceil(8 × 0,75) − 1 = 5 → 1 600
    const lcpBlog = [900, 1000, 1100, 1200, 1400, 1600, 2000, 3000];
    // 5 valeurs : rang ceil(3,75) − 1 = 3 → 80
    const inpBlog = [20, 40, 60, 80, 400];
    const lcpHome = [500, 600, 700, 800, 900];
    const r = agregerParGabarit([
      ...serie("blog", "LCP", [...lcpBlog].reverse()),
      ...serie("blog", "INP", inpBlog),
      ...serie("home", "LCP", lcpHome),
    ]);
    expect(r).toEqual([
      { pageType: "blog", metric: "INP", count: 5, p75: 80 },
      { pageType: "blog", metric: "LCP", count: 8, p75: 1600 },
      { pageType: "home", metric: "LCP", count: 5, p75: 800 },
    ]);
    expect(p75([1, 2, 3, 4])).toBe(3);
  });

  it("écarte les groupes de moins de 5 échantillons et ceux sans gabarit", () => {
    const r = agregerParGabarit([
      ...serie("faq", "LCP", [1, 2, 3, 4]),
      ...serie(null, "LCP", [1, 2, 3, 4, 5, 6]),
      ...serie(undefined, "CLS", [0, 0, 0, 0, 0]),
    ]);
    expect(r).toEqual([]);
  });
});

describe("lireRum", () => {
  it("rend une ligne par gabarit, null (jamais 0) pour une métrique sans données", () => {
    const r = lireRum({
      computed_at: "2026-12-16T02:30:00.000Z",
      window_hours: 24,
      par_gabarit: [
        { pageType: "blog", metric: "LCP", count: 8, p75: 1600 },
        { pageType: "blog", metric: "CLS", count: 6, p75: 0.02 },
        { pageType: "blog", metric: "FCP", count: 9, p75: 900 },
        { pageType: "faq", metric: "INP", count: 4, p75: 50 },
        { pageType: "home", metric: "INP", count: 5, p75: 90 },
      ],
    });
    expect(r).toEqual({
      statut: "ok",
      calculeLe: "2026-12-16T02:30:00.000Z",
      fenetreHeures: 24,
      lignes: [
        { gabarit: "blog", etat: "donnees", lcp: 1600, inp: null, cls: 0.02 },
        { gabarit: "home", etat: "donnees", lcp: null, inp: 90, cls: null },
      ],
    });
  });

  it("sans données : instantané absent, ancien ou illisible", () => {
    for (const v of [null, undefined, "x", {}, { aggregates: [] }]) {
      expect(lireRum(v).statut).toBe("indisponible");
    }
    expect(lireRum({ par_gabarit: [] })).toMatchObject({ statut: "ok", lignes: [] });
  });
});
