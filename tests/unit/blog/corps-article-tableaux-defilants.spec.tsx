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

  it("nomme chaque région : role=region, aria-labelledby vers un id existant, caption sr-only", () => {
    const html = renderToStaticMarkup(<CorpsArticle html={TABLEAU} blocs={null} />);
    expect(html).toMatch(/role="region"/);
    const ref = /aria-labelledby="([^"]+)"/.exec(html)?.[1];
    expect(ref).toBeTruthy();
    expect(html).toContain(`id="${ref}"`);
    expect(html).toMatch(
      new RegExp(`<caption class="sr-only" id="${ref}">Tableau de données</caption>`),
    );
  });

  it("réutilise la légende existante d'un tableau, sans caption sr-only", () => {
    const html = renderToStaticMarkup(
      <CorpsArticle
        html="<table><caption>Prix HT</caption><tr><td>1</td></tr></table>"
        blocs={null}
      />,
    );
    const ref = /aria-labelledby="([^"]+)"/.exec(html)?.[1];
    expect(html).toContain(`<caption id="${ref}">Prix HT</caption>`);
    expect(html).not.toContain("sr-only");
  });

  it("deux tableaux : deux régions, deux id distincts, tous référencés", () => {
    const html = renderToStaticMarkup(<CorpsArticle html={TABLEAU + TABLEAU} blocs={null} />);
    const refs = [...html.matchAll(/aria-labelledby="([^"]+)"/g)].map((m) => m[1]);
    expect(refs).toHaveLength(2);
    expect(new Set(refs).size).toBe(2);
    for (const r of refs) expect(html).toContain(`id="${r}"`);
  });

  it("deux CorpsArticle préfixés : aucun id dupliqué dans la page", () => {
    const html = renderToStaticMarkup(
      <>
        <CorpsArticle html={TABLEAU} blocs={null} prefixeId="avant-" />
        <CorpsArticle html={TABLEAU} blocs={null} prefixeId="apres-" />
      </>,
    );
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(["avant-cap-1", "apres-cap-1"]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
