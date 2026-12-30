/** Défaut 2 : « articles par jour sous relecture » se règle ; absent = 3, comme avant. */
import { describe, expect, it } from "vitest";

import { plafondArticlesDuJour } from "../../queue/plafond-articles-jour";
import { plafondActualitesEffectif, plafondGenerationEffectif } from "../relecture-obligatoire";

const cap = { maxPerDay: 15 };

describe("articles par jour sous relecture", () => {
  it("absent ou aberrant : 3", () => {
    expect(plafondGenerationEffectif(cap, {})).toBe(3);
    for (const v of [0, -1, 2.5, 61, Number.NaN, "10" as unknown as number]) {
      expect(plafondGenerationEffectif(cap, { articlesMaxJourSousRelecture: v })).toBe(3);
    }
  });

  it("réglé à 10 : 10, sans jamais dépasser le plafond général", () => {
    expect(plafondArticlesDuJour(cap, { articlesMaxJourSousRelecture: 10 })).toBe(10);
    expect(plafondArticlesDuJour({ maxPerDay: 6 }, { articlesMaxJourSousRelecture: 10 })).toBe(6);
  });

  it("publication sans relecture et actualités : inchangées", () => {
    const libre = { publicationSansRelectureAutorisee: true, articlesMaxJourSousRelecture: 1 };
    expect(plafondGenerationEffectif(cap, libre)).toBe(15);
    expect(plafondActualitesEffectif(5, { articlesMaxJourSousRelecture: 10 })).toBe(2);
  });
});
