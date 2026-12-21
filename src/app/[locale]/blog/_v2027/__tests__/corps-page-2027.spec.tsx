/**
 * Relecture C3 : la page N du blog v2027 garde la pagination numérotée (première, dernière, voisines)
 * et le formulaire de recherche vers /fr/recherche, comme l'ancien rendu.
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const articles = Array.from({ length: 200 }, (_, i) => ({
  slug: `article-${i}`,
  title: `Article ${i}`,
  excerpt: "Résumé",
  publishedAt: new Date("2026-12-01T00:00:00Z").toISOString(),
  updatedAt: new Date("2026-12-01T00:00:00Z").toISOString(),
  readingMinutes: 5,
  categorySlug: "ia-pme",
}));

vi.mock("@/server/content-gen/blog/loader", () => ({
  loadBlogIndexForView: vi.fn(async () => articles),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...p }: { children: React.ReactNode }) => <a {...p}>{children}</a>,
}));
vi.mock("@/components/pages-2027/socle/CadrePage2027", () => ({
  CadrePage2027: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("../commun", async (orig) => {
  const m = (await orig()) as Record<string, unknown>;
  return { ...m, Feuille2027: () => null };
});

import { CorpsBlogPage2027 } from "../CorpsPage";

async function rendre(page: number) {
  return renderToStaticMarkup(await CorpsBlogPage2027({ page }));
}

describe("blog v2027, page N", () => {
  it("pagination numérotée : première, dernière, voisines, page courante marquée", async () => {
    const html = await rendre(5);
    const nav = html.match(/<nav class="bl-pages"[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect(nav).toContain('aria-label="Pagination des articles"');
    expect(nav).toContain('href="/fr/blog"'); // première
    expect(nav).toContain('href="/fr/blog/page/4"');
    expect(nav).toContain('aria-current="page"');
    expect(nav).toContain('href="/fr/blog/page/6"');
    expect(nav).toContain('href="/fr/blog/page/10"'); // dernière (200 / 20)
    expect(nav).toContain("…");
    expect(nav).toContain('rel="prev"');
    expect(nav).toContain('rel="next"');
  });

  it("dernière page : pas de « Suivant »", async () => {
    const nav = (await rendre(10)).match(/<nav class="bl-pages"[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect(nav).not.toContain('rel="next"');
    expect(nav).toContain('rel="prev"');
  });

  it("formulaire de recherche vers /fr/recherche, champ q, étiqueté", async () => {
    const html = await rendre(2);
    expect(html).toMatch(/<form[^>]*role="search"[^>]*action="\/fr\/recherche"[^>]*method="get"/);
    expect(html).toContain('name="q"');
    expect(html).toContain('for="bl-q-page"');
  });
});
