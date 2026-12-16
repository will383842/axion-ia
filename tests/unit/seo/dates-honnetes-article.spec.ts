// Dates publiques d'un article : elles lisent ArticleTranslation.updatedAt (texte), jamais
// Article.updatedAt, qui bouge sans changement de texte (score de vérification, palier).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (p: string): string => readFileSync(resolve(process.cwd(), p), "utf8");

describe("dates honnêtes des articles", () => {
  it("readers.ts : la liste du blog lit la traduction", () => {
    const src = lire("src/lib/knowledge/readers.ts");
    expect(src).not.toMatch(/updatedAt: a\.updatedAt/);
    expect(src).toMatch(/updatedAt: t\?\.updatedAt/);
  });

  it("actualités : modifiedTime, « Mis à jour le » et JSON-LD lisent la traduction", () => {
    const src = lire("src/app/[locale]/actualites/[slug]/page.tsx");
    expect(src).not.toMatch(/article\.updatedAt/);
    expect(src).not.toMatch(/t\.article\.updatedAt/);
    expect(src).toMatch(/t\.updatedAt/);
  });

  it("category-loader : dateModified du hub lit la traduction", () => {
    const src = lire("src/server/content-gen/blog/category-loader.ts");
    expect(src).toMatch(/articleTranslation\s*\.aggregate/);
    expect(src).not.toMatch(/prisma\.article\s*\.aggregate/);
  });

  it("get-articles-by-ville : updatedAt vient de la traduction", () => {
    const src = lire("src/server/content-gen/blog/get-articles-by-ville.ts");
    expect(src).not.toMatch(/updatedAt: row\.updatedAt/);
    expect(src).toMatch(/updatedAt: t\.updatedAt/);
  });

  it("sitemap-images-blog : lastmod lit la traduction", () => {
    const src = lire("src/app/sitemap-images-blog.xml/route.ts");
    expect(src).not.toMatch(/a\.updatedAt/);
    expect(src).not.toMatch(/\n\s+updatedAt: true,\n\s+publishedAt: true,\n\s+templateVariant/);
  });

  it("sitemap-index : lastmod blog et actualités lisent la traduction", () => {
    const src = lire("src/app/sitemap-index.xml/route.ts");
    expect(src).not.toMatch(/prisma\.article\.findFirst/);
    expect(src).toMatch(/articleTranslation\.findFirst/);
  });
});

describe("dates honnêtes : sitemaps blog et actus evergreen", () => {
  it("sitemap.ts : lastmod blog lit la traduction", () => {
    const src = lire("src/app/sitemap.ts");
    expect(src).toMatch(/updatedAt: t\.updatedAt/);
    expect(src).not.toMatch(/updatedAt: r\.updatedAt/);
  });

  it("sitemap-news-evergreen : lastmod lit la traduction", () => {
    const src = lire("src/app/sitemap-news-evergreen.xml/route.ts");
    expect(src).toMatch(/t\.updatedAt/);
    expect(src).not.toMatch(/row\.updatedAt/);
  });
});
