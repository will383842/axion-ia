import { describe, expect, it } from "vitest";
import { type Champs, type Overrides, empreinte, integrerOverrides, proposerArticle } from "./plan";
import { motsDe } from "./regles";
import { estModifie, listeAPurger } from "./urls-a-purger";

const CLE = "article:a1";
const ARTICLE = {
  id: "a1",
  directAnswer: "Texte propre.",
  faqJson: null,
  keyTakeaway: null,
  expertQuoteText: null,
  featuredImageAltFr: null,
  featuredImageAltEn: null,
};
const TRADUCTIONS = ["/fr/blog/mon-article", "/en/blog/my-article"];

/** Même enchaînement que la boucle article du script. */
function urlsDeLArticle(overrides: Overrides): string[] {
  const p = proposerArticle(ARTICLE);
  const r = integrerOverrides(p, CLE, ARTICLE as unknown as Champs, overrides);
  return estModifie(r.proposition) ? TRADUCTIONS : [];
}

describe("URL à purger : décidées d'après la proposition finale", () => {
  it("proposition automatique vide + override applicable : les traductions sont purgées", () => {
    expect(estModifie(proposerArticle(ARTICLE))).toBe(false);
    const urls = urlsDeLArticle({
      [CLE]: {
        directAnswer: {
          origine: empreinte(ARTICLE.directAnswer),
          valeur: "Mieux.",
          pertesAcceptees: motsDe(ARTICLE.directAnswer),
        },
      },
    });
    expect(urls).toEqual(TRADUCTIONS);
  });
  it("aucune modification finale : aucune URL", () => {
    expect(urlsDeLArticle({})).toEqual([]);
    expect(urlsDeLArticle({ [CLE]: { directAnswer: { origine: "autre", valeur: "X." } } })).toEqual(
      [],
    );
  });
  it("liste finale sans doublon", () => {
    expect(listeAPurger([...TRADUCTIONS, ...TRADUCTIONS])).toEqual([
      "/en/blog/my-article",
      "/fr/blog/mon-article",
    ]);
  });
});
