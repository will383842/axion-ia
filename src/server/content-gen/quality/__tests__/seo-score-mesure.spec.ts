import { describe, expect, it } from "vitest";
import { computeSeoScore, compterH2HorsSources, echapperRegExp } from "../seo-score";
import { appendSourcesSection, articlePageSeoDefaults } from "../article-quality";

const mots = (n: number) => Array.from({ length: n }, (_, i) => `mot${i % 7}`).join(" ");
const corps8H2 = Array.from(
  { length: 8 },
  (_, i) => `<h2>Section ${i + 1}</h2><p>${mots(120)}</p>`,
).join("");
const corpsAvecSources = appendSourcesSection(corps8H2, [
  { url: "https://www.insee.fr/a", title: "Insee" },
  { url: "https://www.economie.gouv.fr/b", title: "DGE" },
]);

describe("H2 « Sources » hors limite", () => {
  it("article type à 8 H2 + Sources : 8 H2 comptés, score H2 plein", () => {
    expect((corpsAvecSources.match(/<h2[\s>]/g) ?? []).length).toBe(9);
    expect(compterH2HorsSources(corpsAvecSources)).toBe(8);
    const r = computeSeoScore({
      title: "t".repeat(55),
      metaDescription: "m".repeat(150),
      bodyHtml: corpsAvecSources,
      bodyText: mots(900),
      directAnswer: mots(50),
    });
    expect(r.breakdown.find((c) => c.criterion === "3-8 H2")?.got).toBe(10);
  });

  it("9 vrais H2 + Sources restent refusés (10 au total hors Sources = 9)", () => {
    const h = Array.from({ length: 9 }, (_, i) => `<h2>S${i}</h2>`).join("") + "<h2>Sources</h2>";
    expect(compterH2HorsSources(h)).toBe(9);
  });

  it("seul le DERNIER H2 « Sources » est exclu : répété ou placé ailleurs, il compte", () => {
    const vrais = Array.from({ length: 7 }, (_, i) => `<h2>S${i}</h2>`).join("");
    expect(compterH2HorsSources(`<h2>Sources</h2>${vrais}`)).toBe(8);
    expect(compterH2HorsSources(`${vrais}<h2>Sources</h2><h2>Sources</h2>`)).toBe(8);
    expect(compterH2HorsSources(`${vrais}<h2 class="x"><em>Sources</em></h2>`)).toBe(7);
  });
});

describe("mesure du score SEO", () => {
  const base = {
    title: "t".repeat(55),
    metaDescription: "m".repeat(150),
    bodyHtml: corps8H2,
    bodyText: mots(900),
  };
  it("titre vide : pas de point H1 accordé", () => {
    const r = computeSeoScore({ ...base, title: "", hasPageH1: true });
    expect(r.breakdown.find((c) => c.criterion === "H1 unique")?.got).toBe(0);
  });
  it("canonical mal formée : aucun point plein", () => {
    const r = computeSeoScore({ ...base, canonical: "https://axion-ia.com/" });
    expect(r.breakdown.find((c) => c.criterion === "Canonical absolute")?.got).toBe(1);
  });
  it("réponse directe : 40-60 mots seulement", () => {
    const got = (n: number) =>
      computeSeoScore({ ...base, directAnswer: mots(n) }).breakdown.find((c) =>
        c.criterion.startsWith("Direct answer"),
      )?.got;
    expect(got(60)).toBe(8);
    expect(got(70)).toBe(5);
  });
  it("mot-clé à métacaractères : pas d'exception, comptage littéral", () => {
    expect(echapperRegExp("c++ (b2b)")).toBe("c\\+\\+ \\(b2b\\)");
    expect(() =>
      computeSeoScore({
        ...base,
        primaryKeyword: "ia (b2b",
        bodyText: "x ia (b2b ia (b2b ia (b2b",
      }),
    ).not.toThrow();
    const r = computeSeoScore({ ...base, primaryKeyword: "c++", bodyText: "c++ c++ c++" });
    expect(r.breakdown.find((c) => c.criterion.startsWith("Primary KW"))?.reason).toContain(
      "body=3",
    );
  });
  it("sans image mesurée, les points image ne sont pas accordés", () => {
    const r = computeSeoScore({ ...base, ...articlePageSeoDefaults("a-b", "blog_article") });
    expect(r.breakdown.find((c) => c.criterion === "Images alt + caption")?.got).toBe(0);
  });
});
