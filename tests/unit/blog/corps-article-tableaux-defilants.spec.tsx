/** C41 — chaque <table> du corps d'article est dans un cadre défilant (téléphone), sans JS client. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CorpsArticle } from "@/components/article-v2/CorpsArticle";

const TABLEAU =
  "<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>";

describe("CorpsArticle — tableaux", () => {
  it("enveloppe chaque tableau dans .table-scroll focusable", () => {
    const html = renderToStaticMarkup(
      <CorpsArticle html={`<p>x</p>${TABLEAU}${TABLEAU}`} blocs={null} />,
    );
    expect(html.match(/class="table-scroll"/g)).toHaveLength(2);
    expect(html).toMatch(/<div[^>]*table-scroll[^>]*tabindex="0"/);
    expect(html).toMatch(/<div[^>]*table-scroll[^>]*>\s*<table/);
  });

  it("est idempotent : un corps déjà enveloppé ne l'est pas deux fois", () => {
    const une = renderToStaticMarkup(<CorpsArticle html={TABLEAU} blocs={null} />);
    const interieur = une.replace(/^<div class="corps-html">/, "").replace(/<\/div>$/, "");
    const deux = renderToStaticMarkup(<CorpsArticle html={interieur} blocs={null} />);
    expect(deux.match(/table-scroll/g)).toHaveLength(1);
  });

  it("laisse intact un corps sans tableau", () => {
    const html = renderToStaticMarkup(<CorpsArticle html="<p>Axion-IA.com</p>" blocs={null} />);
    expect(html).toBe('<div class="corps-html"><p>Axion-IA.com</p></div>');
  });
});
