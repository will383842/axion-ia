// La fiche d'une actualité (« à relire » ou publiée) montre le même en-tête que la page publique :
// lecture réelle (`lireFiche`), composant réel (`CorpsActualite2027`), un seul h1, aucun JSON-LD.
import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  article: {
    id: "7b0c0c0e-0000-4000-8000-000000000001",
    isNews: true,
    templateVariant: null,
    status: "published",
    generatedByJobId: null,
    translations: [{ slug: "une-breve" }],
  },
  traduction: {
    title: "Une brève : ce qui change",
    slug: "une-breve",
    body: "<p>En bref</p><ul><li>Un point.</li></ul><h2>Détail</h2><p>Texte.</p>",
    bodyText: "Texte.",
    excerpt: "Son chapô.",
    metaDescription: null,
    metaTitle: null,
    ogImage: null,
    updatedAt: new Date("2026-12-15T09:00:00Z"),
    article: {
      id: "7b0c0c0e-0000-4000-8000-000000000001",
      publishedAt: new Date("2026-12-15T09:00:00Z"),
      createdAt: new Date("2026-12-14T09:00:00Z"),
      featuredImage: "https://images.unsplash.com/photo-1",
      featuredImageAltFr: "Une réunion",
      featuredImagePhotographerName: "Jeanne Photo",
      featuredImagePhotographerUrl: "https://unsplash.com/@jeanne",
      newsSourceUrl: "https://source.example/article",
      newsSourceName: "La Source",
      newsCategory: null,
      publishedAtDateline: null,
      keyTakeaway: null,
      expertQuoteName: null,
      expertQuoteTitle: null,
      expertQuoteText: null,
      faqJson: null,
      indexationTier: "tier_1_indexable",
      category: null,
    },
  },
  job: {
    id: "j1",
    status: "needs_review",
    contentType: "blog_from_rss",
    anchorVilleSlug: null,
    inputPayload: { rssLink: "https://source.example/article", rssSourceName: "La Source" },
    templateId: null,
    createdAt: new Date("2026-12-14T09:00:00Z"),
    outputJsonRaw: {
      title: "Une brève : ce qui change",
      metaDescription: "Son chapô.",
      bodyHtml: "<p>En bref</p><ul><li>Un point.</li></ul><p>Texte.</p>",
      bodyText: "Texte.",
    },
    errorMessage: null,
    reviewQueue: null,
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findUnique: async () => h.article },
    articleTranslation: { findFirst: async () => structuredClone(h.traduction) },
    contentCitation: { findMany: async () => [] },
    contentGenJob: { findUnique: async () => h.job },
  },
}));
vi.mock("@/server/content-gen/blog/loader", () => ({
  loadBlogArticleForView: async () => ({
    slug: "une-breve",
    title: "Une brève : ce qui change",
    body: "<p>Corps</p>",
    excerpt: "",
    metaDescription: "",
    directAnswer: null,
    isNews: true,
    featuredImage: null,
  }),
  chargerTypeContenu: async () => "blog_from_rss",
  loadAdjacentArticlesByType: async () => ({ prev: null, next: null }),
  loadPeopleAlsoAsk: async () => [],
}));
vi.mock("@/server/content-gen/links/related-articles", () => ({
  findRelatedArticles: async () => [],
  segmentForArticleType: (t: string) => t,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...p }: { children: React.ReactNode }) => <a {...p}>{children}</a>,
  getPathname: ({ href, locale }: { href: string; locale: string }) => `/${locale}${href}`,
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: "super_admin" } }) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/features/console-contenus/fiche/actions", () => ({
  approuverDepuisFiche: async () => {},
  demanderModificationsDepuisFiche: async () => {},
}));
vi.mock("@/features/console-contenus/fiche/fiche.css", () => ({}));

import PageFiche from "../../../../app/[locale]/(console-contenus)/[adminPrefix]/contenus/article/[cle]/page";
import { CorpsActualite2027 } from "@/app/[locale]/actualites/[slug]/_v2027/Corps";
import { chargerActualitePubliee } from "@/app/[locale]/actualites/[slug]/charger";

async function html(el: React.ReactNode): Promise<string> {
  const flux = await renderToReadableStream(el);
  await flux.allReady;
  return (await new Response(flux).text()).replace(/<!-- -->/g, "");
}

const fiche = async (cle: string) =>
  html(await PageFiche({ params: Promise.resolve({ adminPrefix: "pfx", cle }) }));

const pagePublique = async () => {
  const t = await chargerActualitePubliee("une-breve");
  return html(await CorpsActualite2027({ t: t!, slug: "une-breve" }));
};

/** L'en-tête visible : le JSON-LD du fil d'Ariane n'existe que sur la page publique. */
const entete = (s: string) =>
  (/<header class="[^"]*ac-top"[\s\S]*?<\/header>/.exec(s)?.[0] ?? "").replace(
    /<script[\s\S]*?<\/script>/g,
    "",
  );

describe("fiche d'une actualité : le rendu de la page publique", () => {
  it("a- publiée : même en-tête que la page (source, dates et image réelles)", async () => {
    const publique = await pagePublique();
    const s = await fiche("a-a1");
    expect(entete(publique)).toContain('id="hero-heading"');
    expect(entete(s)).toBe(entete(publique));
    expect(entete(s)).toContain('dateTime="2026-12-15T09:00:00.000Z"');
    expect(entete(s)).toContain("Jeanne Photo");
    expect(s).toContain("https://source.example/article");
    expect(s.match(/<h1/g)).toHaveLength(1);
    expect(publique).toContain("application/ld+json");
    expect(s).not.toContain("application/ld+json");
    expect(s).not.toContain('type="text/markdown"');
  });

  it("j- à relire : même en-tête, sans date inventée, un seul h1", async () => {
    const s = await fiche("j-j1");
    expect(entete(s)).toContain('class="p27-sec p27-sec--peche ac-top"');
    expect(entete(s)).toContain('id="hero-heading"');
    expect(entete(s)).not.toContain("<time");
    expect(entete(s)).not.toContain("Publié le");
    expect(s).toContain("La Source");
    expect(s).toContain('<h2 id="t-ess">L’essentiel</h2>');
    expect(s).toMatch(/class="ac-ess ac-coches"[\s\S]*?<ul><li>Un point\.<\/li><\/ul>/);
    expect(s.match(/<h1/g)).toHaveLength(1);
    expect(s).not.toContain("application/ld+json");
  });
});
