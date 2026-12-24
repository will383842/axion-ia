import { describe, expect, it } from "vitest";

import { etalonner, N_MIN_PAGES } from "../etalonnage";

/** `cite` pages citées puis `non` pages non citées ; `a` suit la citation, `b` en est indépendant. */
function jeu(cite: number, non: number) {
  const pages = Array.from({ length: cite + non }, (_, i) => ({
    chemin: `/fr/p${i}`,
    criteres: [
      ...(i < cite ? (i % 5 ? ["faq"] : []) : i % 5 ? [] : ["faq"]),
      ...(i % 2 ? ["markdown"] : []),
      "indexable",
    ],
  }));
  const urls = pages.slice(0, cite).map((p) => `https://www.axion-ia.com${p.chemin}/?x=1`);
  return { pages, urls };
}

describe("étalonnage de la citabilité", () => {
  it(`sous ${N_MIN_PAGES} pages citées : pas assez de données, aucune conclusion`, () => {
    const { pages, urls } = jeu(29, 100);
    const r = etalonner(pages, urls);
    expect(r.etat).toBe("insuffisant");
    expect(r.pagesCitees).toBe(29);
    expect(r.criteres).toEqual([]);
  });

  it("sous le seuil de pages non citées : pas assez de données non plus", () => {
    const { pages, urls } = jeu(100, 29);
    expect(etalonner(pages, urls).etat).toBe("insuffisant");
  });

  it("corrélation sur un jeu connu : effet, sans effet, indéterminé", () => {
    const { pages, urls } = jeu(50, 50);
    const r = etalonner(pages, urls);
    expect(r.etat).toBe("calcule");
    expect(r).toMatchObject({ pages: 100, pagesCitees: 50 });
    const c = (id: string) => r.criteres.find((x) => x.id === id)!;
    // faq : 40/50 citées contre 10/50 non citées → phi = 0,6
    expect(c("faq").r).toBeCloseTo(0.6, 10);
    expect(c("faq").verdict).toBe("effet");
    expect(c("faq").bas).toBeGreaterThan(0.4);
    expect(c("faq").haut).toBeLessThan(0.75);
    expect(c("markdown").r).toBeCloseTo(0, 10);
    expect(c("markdown").verdict).toBe("sans_effet");
    // toutes les pages l'ont : aucune comparaison possible
    expect(c("indexable")).toMatchObject({ r: null, verdict: "indetermine" });
  });

  it("ignore les domaines tiers et les pages sans détail de critères", () => {
    const { pages, urls } = jeu(40, 40);
    const r = etalonner(
      [...pages, { chemin: "/fr/ancienne" }],
      [...urls, "https://axion-ia.com.exemple.fr/fr/p60", "pas une url"],
    );
    expect(r).toMatchObject({ pages: 80, pagesCitees: 40 });
  });
});
