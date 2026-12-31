/**
 * Garde : chaque contenu long (blog, actualité, guide) rend la carte « L'essentiel », son action, les
 * encarts partenaires (carte de fin et Systeme.io), le partage et la boîte source. Rougit si l'un de
 * ces blocs est débranché.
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
const SOURCE = { url: "https://www.insee.fr/a", title: "Une étude" };
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentCitation: {
      findMany: async () => [
        { externalReference: { ...SOURCE, publisher: null, publishedAt: null } },
      ],
    },
  },
}));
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
// Assez long pour qu'une place tienne les 900 px de Systeme.io.
const LONG = "Une phrase de texte courant. ".repeat(60);
const HTML = `<p>Intro.</p>${[1, 2, 3, 4].map((k) => `<h2 id="s${k}">Section ${k}</h2><p>${LONG}</p>`).join("")}`;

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
    sources: [{ name: SOURCE.title, url: SOURCE.url }],
    slug: "a",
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
        newsSourceName: "La Source",
        newsSourceUrl: SOURCE.url,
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
      citations: [{ name: SOURCE.title, url: SOURCE.url }],
      keyTakeaway: "Point à retenir.",
      expertQuote: null,
    } as never,
  });

const COLONNE = /<aside class="ac-aside"[^>]*><div class="ac-action">/;
const PARTAGE = /aria-label="Partager/;

describe.each([
  ["blog", blog, [/href="\/fr\/appel"/, PARTAGE, /href="https:\/\/www\.insee\.fr\/a"/]],
  ["actualité", actualite, [COLONNE, PARTAGE, /ac-boite ac-origine/, /<b>Sources citées<\/b>/]],
  ["guide", guide, [COLONNE, PARTAGE, /<b>Sources citées<\/b>/]],
])("%s : les blocs d'un contenu long", (_nom, page, blocs) => {
  it("« L'essentiel », action, encarts partenaires, partage et boîte source", async () => {
    const h = renderToStaticMarkup(await page()).replace(/<style[\s\S]*?<\/style>/g, "");
    expect(h).toMatch(/<h2[^>]*>L’essentiel<\/h2>/);
    for (const bloc of blocs) expect(h).toMatch(bloc);
    expect(h).toContain('class="pa-fin"');
    expect(h).toContain('class="sy-enc"');
  });
});
