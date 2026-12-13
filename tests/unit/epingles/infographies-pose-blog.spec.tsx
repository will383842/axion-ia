import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * `blog/[slug]` a DEUX rendus (plan § 3.2) : l'ancien (V1) et les gabarits V2. Un test chacun, car
 * poser le bloc sur l'un seul laisserait l'autre muet selon l'interrupteur BLOG_GABARITS_V2.
 */
const page = readFileSync(join(process.cwd(), "src/app/[locale]/blog/[slug]/page.tsx"), "utf8");

vi.mock("../../../src/components/article-v2/gabarits/GabaritAnalyse", () => ({
  GabaritAnalyse: () => <main data-gabarit="analyse">corps</main>,
}));
vi.mock("../../../src/components/article-v2/gabarits/GabaritGuide", () => ({
  GabaritGuide: () => null,
}));
vi.mock("../../../src/components/article-v2/gabarits/GabaritComparatif", () => ({
  GabaritComparatif: () => null,
}));
vi.mock("../../../src/components/article-v2/gabarits/GabaritSelection", () => ({
  GabaritSelection: () => null,
}));
vi.mock("../../../src/components/article-v2/gabarits/GabaritCas", () => ({
  GabaritCas: () => null,
}));
vi.mock("../../../src/components/article-v2/gabarits/GabaritDefinition", () => ({
  GabaritDefinition: () => null,
}));
vi.mock("../../../src/components/article-v2/gabarits/GabaritFaq", () => ({
  GabaritFaq: () => null,
}));
vi.mock("../../../src/components/article-v2/gabarits/GabaritChiffres", () => ({
  GabaritChiffres: () => null,
}));

describe("blog/[slug], rendu V1 (ancien)", () => {
  it("le composant est posé hors de la colonne de lecture, avant les articles connexes, avec le chemin du slug", () => {
    const v1 = page.slice(
      page.indexOf("return (\n    <>", page.indexOf("if (gabaritsV2Actifs())")),
    );
    const pos = v1.indexOf("<InfographiesDeLaPage");
    expect(pos).toBeGreaterThan(-1);
    expect(v1.slice(pos, pos + 120)).toContain("chemin={`/fr/blog/${slug}`}");
    expect(pos).toBeGreaterThan(v1.indexOf("<ArticleSources"));
    expect(pos).toBeLessThan(v1.indexOf("<SuggestedContent"));
  });
});

describe("blog/[slug], rendu V2 (gabarits)", () => {
  it("la page passe `infographies` au gabarit", () => {
    const v2 = page.slice(
      page.indexOf("<ArticleGabarit"),
      page.indexOf("/>\n    );", page.indexOf("<ArticleGabarit")),
    );
    expect(v2).toMatch(/infographies=\{<InfographiesDeLaPage chemin=\{`\/fr\/blog\/\$\{slug\}`\}/);
  });

  it("l'aiguillage rend le bloc APRÈS le gabarit ; sans `infographies`, le rendu est celui d'avant", async () => {
    const { ArticleGabarit } = await import("../../../src/components/article-v2/ArticleGabarit");
    const base = { gabarit: "analyse" } as never;
    const sans = renderToStaticMarkup(ArticleGabarit(base));
    expect(sans).toBe('<main data-gabarit="analyse">corps</main>');
    const avec = renderToStaticMarkup(
      ArticleGabarit({ gabarit: "analyse", infographies: <aside id="inf">images</aside> } as never),
    );
    expect(avec).toBe('<main data-gabarit="analyse">corps</main><aside id="inf">images</aside>');
  });
});
