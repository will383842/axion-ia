/**
 * Garde : chaque contenu long (blog, actualité, guide) rend la carte « L'essentiel », son action et la
 * carte partenaires. Rougit si l'un de ces blocs est débranché.
 * Le blog n'a pas d'action en colonne : son action est le dernier écran « Réserver un appel ».
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: (p: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={String(p.src)} alt={String(p.alt)} />
  ),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { contentCitation: { findMany: async () => [] } } }));
vi.mock("@/i18n/navigation", () => ({
  getPathname: ({ href, locale }: { href: string; locale: string }) => `/${locale}${href}`,
}));
vi.mock("@/server/content-gen/links/related-articles", () => ({
  findRelatedArticles: async () => [],
  segmentForArticleType: (t: string) => t,
}));
vi.mock("@/server/content-gen/blog/loader", () => ({
  loadAdjacentArticlesByType: async () => ({ prev: null, next: null }),
  loadPeopleAlsoAsk: async () => [],
}));
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({ InfographiesDeLaPage: () => null }));
vi.mock("@/components/sections/LiensCommerciaux", () => ({ LiensCommerciaux: () => null }));
vi.mock("@/components/content-gen/ArticleNewsletterInline", () => ({
  ArticleNewsletterInline: () => null,
}));
vi.mock("@/components/content-gen/ArticleSources", () => ({
  ArticleSources: () => null,
  aDesSourcesAffichables: () => false,
  sourceAffichable: () => true,
}));
vi.mock("@/components/content-gen/ArticleTransparencyBlock", () => ({
  ArticleTransparencyBlock: () => null,
}));
vi.mock("@/components/pages-2027/socle/CadrePage2027", () => ({
  CadrePage2027: (p: { children?: ReactNode }) => <div>{p.children}</div>,
}));

import { CorpsActualite2027 } from "@/app/[locale]/actualites/[slug]/_v2027/Corps";
import { CorpsArticle2027, type PropsArticle2027 } from "@/app/[locale]/blog/_v2027/CorpsArticle";
import { CorpsGuide2027 } from "@/app/[locale]/guides/[slug]/_v2027/Corps";

const MAINTENANT = new Date("2026-12-31T12:00:00Z");
const DATE = new Date("2026-12-01T09:00:00Z");
const HTML = `<p>Intro.</p>${[1, 2, 3, 4].map((k) => `<h2 id="s${k}">Section ${k}</h2><p>Texte ${k}.</p>`).join("")}`;

async function blog() {
  const props: PropsArticle2027 = {
    titre: "Titre",
    chapo: "Chapo",
    categorySlug: "blog-audits-ia",
    categorie: "Audit IA",
    publieLe: "2026-12-01",
    majLe: null,
    lecture: "5 min",
    auteur: { nom: "A B", href: "/equipe/a", role: "Fondateur", avatarUrl: "/a.png" },
    html: HTML,
    sommaire: [1, 2, 3, 4].map((i) => ({ anchor: `s${i}`, title: `Section ${i}` })),
    essentiel: "Point à retenir.",
    photo: null,
    jsonLd: [],
    fil: [],
    sources: [],
    sourcesVerifiees: null,
    voisins: { prev: null, next: null },
    lies: [],
    markdown: null,
    complements: null,
    fin: null,
    maintenant: MAINTENANT,
    gabarit: "analyse",
  };
  return <CorpsArticle2027 {...props} />;
}

const actualite = () =>
  CorpsActualite2027({
    slug: "a",
    maintenant: MAINTENANT,
    t: {
      title: "Titre",
      body: HTML,
      bodyText: "Texte.",
      excerpt: "Chapô.",
      metaDescription: null,
      ogImage: null,
      updatedAt: null,
      article: {
        id: "a1",
        publishedAt: DATE,
        createdAt: DATE,
        keyTakeaway: "Point à retenir.",
        indexationTier: "tier_2_noindex_follow",
        category: null,
      },
    } as never,
  });

const guide = () =>
  CorpsGuide2027({
    slug: "g",
    maintenant: MAINTENANT,
    guide: {
      title: "Titre",
      excerpt: "Chapô.",
      body: HTML,
      tier: "tier_1_indexable",
      publishedAt: DATE,
      updatedAt: DATE,
      readingTimeMinutes: 3,
      steps: [],
      hasStructuredSteps: false,
      faqItems: [],
      citations: [],
      keyTakeaway: "Point à retenir.",
      expertQuote: null,
    } as never,
  });

describe.each([
  ["blog", blog, /href="\/fr\/appel"/],
  ["actualité", actualite, /<aside class="ac-aside"[^>]*><div class="ac-action">/],
  ["guide", guide, /<aside class="ac-aside"[^>]*><div class="ac-action">/],
])("%s : les blocs d'un contenu long", (_nom, page, action) => {
  it("carte « L'essentiel », action et carte partenaires", async () => {
    const h = renderToStaticMarkup(await page()).replace(/<style[\s\S]*?<\/style>/g, "");
    expect(h).toMatch(/<h2[^>]*>L’essentiel<\/h2>/);
    expect(h).toMatch(action);
    expect(h).toContain('class="pa-fin"');
  });
});
