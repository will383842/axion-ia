import { describe, expect, it } from "vitest";

import { problemesDuTexte } from "../../e2e/fixtures/formateurs/v2n-lecture";

describe("problemesDuTexte : le contenu des balises <style> n'est pas lu", () => {
  it("un sélecteur CSS entre crochets n'est pas un crochet non rempli", () => {
    expect(
      problemesDuTexte('<style type="text/css">a[href] { color: red }</style> Bonjour'),
    ).toEqual([]);
  });

  it("un vrai crochet hors style reste signalé", () => {
    expect(problemesDuTexte("<style>a[href]{}</style> Bonjour [prénom], à bientôt.")).toEqual([
      "crochet non rempli « [prénom] »",
    ]);
  });
});
