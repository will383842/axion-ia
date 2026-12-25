import { describe, it, expect } from "vitest";
import { doubleConditionArticleVerifiee } from "./double-condition-article";
import { tierNaissancePublication } from "./relecture-obligatoire";
import type { IssuePointFinal } from "../porte-qualite/point-final";

const ENV = {
  CONTENT_GEN_FACTCHECK_CLAUDE: "true",
  CONTENT_GEN_BLOG_CLAUDE: "true",
  CONTENT_GEN_CLAUDE_TYPES: "tous",
};
const SORTIE = {
  title: "Titre",
  directAnswer: "Réponse.",
  bodyHtml: "<p>Selon l'INSEE, 75 % des entreprises utilisent un outil.</p>",
  factCheckClaudePasse: true,
};
const PORTE_OK = {
  action: "publier",
  verdict: {
    verdict: "publiable",
    note: 100,
    seuilsFiges: { seuilBloque: 70, seuilPublication: 85 },
    motifs: [],
    criteres: [{ statut: "ok" }],
  },
} as unknown as IssuePointFinal;

const base = {
  contentType: "blog_article",
  output: SORTIE as unknown,
  env: ENV as Readonly<Record<string, string | undefined>>,
  porte: PORTE_OK,
  reviewedBy: null as string | null,
  existingArticle: false,
};

describe("doubleConditionArticleVerifiee : table de vérité", () => {
  it("tout réussi → vrai", () => {
    expect(doubleConditionArticleVerifiee(base)).toBe(true);
  });
  it("humain présent → faux", () => {
    expect(doubleConditionArticleVerifiee({ ...base, reviewedBy: "will" })).toBe(false);
  });
  it("article existant → faux", () => {
    expect(doubleConditionArticleVerifiee({ ...base, existingArticle: true })).toBe(false);
  });
  it("actualité RSS → faux même si tout réussi", () => {
    expect(doubleConditionArticleVerifiee({ ...base, contentType: "blog_from_rss" })).toBe(false);
  });
  it("fact-check éteint → faux", () => {
    expect(
      doubleConditionArticleVerifiee({
        ...base,
        env: { ...ENV, CONTENT_GEN_FACTCHECK_CLAUDE: "false" },
      }),
    ).toBe(false);
  });
  it("marqueur absent ou non strictement true → faux", () => {
    expect(
      doubleConditionArticleVerifiee({
        ...base,
        output: { ...SORTIE, factCheckClaudePasse: undefined },
      }),
    ).toBe(false);
    expect(
      doubleConditionArticleVerifiee({
        ...base,
        output: { ...SORTIE, factCheckClaudePasse: "true" },
      }),
    ).toBe(false);
  });
  it("aucune affirmation à vérifier (L3) → pas un refus", () => {
    expect(
      doubleConditionArticleVerifiee({
        ...base,
        output: { ...SORTIE, bodyHtml: "<p>Bonjour.</p>" },
      }),
    ).toBe(true);
  });
  it("beaucoup d'affirmations, couvertes par la vérification par lots (L3) → vrai", () => {
    const beaucoup = Array.from({ length: 60 }, (_, i) => `Le taux est de ${i + 10} %.`).join(" ");
    expect(
      doubleConditionArticleVerifiee({
        ...base,
        output: { ...SORTIE, bodyHtml: beaucoup, factCheckAffirmationsVerifiees: 60 },
      }),
    ).toBe(true);
  });
  it("trop d'affirmations (tronqué) → faux", () => {
    const beaucoup = Array.from({ length: 60 }, (_, i) => `Le taux est de ${i + 10} %.`).join(" ");
    expect(
      doubleConditionArticleVerifiee({ ...base, output: { ...SORTIE, bodyHtml: beaucoup } }),
    ).toBe(false);
  });
  it("porte inerte, retenue, critère toléré → faux", () => {
    expect(
      doubleConditionArticleVerifiee({ ...base, porte: { action: "inerte" } as IssuePointFinal }),
    ).toBe(false);
    expect(
      doubleConditionArticleVerifiee({
        ...base,
        porte: { action: "retenir", code: "x", raison: "y" } as IssuePointFinal,
      }),
    ).toBe(false);
    const tolere = {
      action: "publier",
      verdict: { verdict: "publiable", motifs: [], criteres: [{ statut: "tolere" }] },
    } as unknown as IssuePointFinal;
    expect(doubleConditionArticleVerifiee({ ...base, porte: tolere })).toBe(false);
  });
  it("type qui n'est pas un article de blog, même avec CONTENT_GEN_CLAUDE_TYPES=tous : faux", () => {
    for (const contentType of ["case_study", "page", "blog_from_rss"]) {
      expect(
        doubleConditionArticleVerifiee({
          ...base,
          contentType,
          env: { ...base.env, CONTENT_GEN_CLAUDE_TYPES: "tous" },
        }),
      ).toBe(false);
    }
  });
});

describe("tierNaissancePublication avec le nouveau champ", () => {
  it("vrai → tier 1", () => {
    expect(
      tierNaissancePublication({ reviewedBy: null, doubleConditionArticleVerifiee: true }),
    ).toBe("tier_1_indexable");
  });
  it("absent ou faux → tier 2", () => {
    expect(tierNaissancePublication({ reviewedBy: null })).toBe("tier_2_noindex_follow");
    expect(
      tierNaissancePublication({ reviewedBy: null, doubleConditionArticleVerifiee: false }),
    ).toBe("tier_2_noindex_follow");
  });
  it("ancien champ plan 365 inchangé", () => {
    expect(
      tierNaissancePublication({ reviewedBy: null, doubleConditionPlan365Verifiee: true }),
    ).toBe("tier_1_indexable");
  });
});
