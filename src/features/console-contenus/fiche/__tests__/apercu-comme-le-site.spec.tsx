// C53 : l'aperçu d'un article dans la console est rendu par le MÊME composant que la page publique
// (CorpsArticle2027), avec le même gabarit, en lecture seule, sans JSON-LD ni préfixe admin.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...p }: { children: React.ReactNode }) => <a {...p}>{children}</a>,
}));

import { ApercuSite } from "../ApercuSite";
import { gabarit2027 } from "../../../../app/[locale]/blog/_v2027/rendu-commun";
import type { BlogArticleView } from "@/server/content-gen/blog/loader";

const VIEW = {
  slug: "apercu-j1",
  title: "Comment former son équipe : le guide",
  metaTitle: null,
  metaDescription: "Un chapô.",
  excerpt: "Un chapô.",
  body: "",
  publishedAt: "2026-12-20T08:00:00.000Z",
  updatedAt: null,
  readingTime: "5 min",
  author: "Axion-IA.com",
  category: "",
  categorySlug: null,
  villeSlug: null,
  tags: [],
  tier: "tier-3-noindex-nofollow",
  source: "db",
  isNews: false,
  featuredImage: null,
  ogImage: null,
  ogImageWidth: null,
  ogImageHeight: null,
  featuredImageAlt: null,
  featuredImageWidth: null,
  featuredImageHeight: null,
  directAnswer: null,
  photographerName: null,
  photographerUrl: null,
  citations: [],
  faqItems: [{ question: "Pourquoi ?", answer: "Parce que." }],
  keyTakeaway: null,
  expertQuote: null,
  generatedByJobId: "j1",
  fsPost: null,
} as unknown as BlogArticleView;

const HTML = "<h2>Première partie</h2><p>Texte.</p><h2>Seconde</h2><p>Suite.</p>";

function rendre(gabarit: Parameters<typeof ApercuSite>[0]["gabarit"], view = VIEW): string {
  return renderToStaticMarkup(
    <ApercuSite
      view={view}
      html={HTML}
      tocItems={[]}
      chapo="Un chapô."
      tldr={null}
      gabarit={gabarit}
    />,
  );
}

describe("aperçu console = rendu public 2027", () => {
  beforeEach(() => {
    process.env.BLOG_GABARITS_V2 = "true";
  });
  afterEach(() => {
    delete process.env.BLOG_GABARITS_V2;
  });

  it("rend la page 2027 (data-refonte) avec le data-gabarit choisi", () => {
    const h = rendre("faq");
    expect(h).toContain('data-refonte="2027"');
    expect(h).toContain('data-gabarit="faq"');
    expect(h).toContain("Comment former son équipe");
    expect(h.match(/<h1/g)).toHaveLength(1);
  });

  it("rend les blocs et la feuille du gabarit, pas seulement son nom", () => {
    expect(rendre("guide")).toContain("/refonte/pages/blog-gabarit-guide.css");
    expect(rendre("selection")).toContain("/refonte/pages/blog-gabarit-selection.css");
  });

  it("lecture seule : aucun JSON-LD, aucun formulaire, aucun préfixe admin", () => {
    const h = rendre("guide");
    expect(h).not.toContain("application/ld+json");
    expect(h).not.toContain("<form");
    expect(h).not.toMatch(/\/(admin|console)[-/]/i);
  });

  it("même choix de gabarit que la page : un seul module, titre compris", () => {
    expect(gabarit2027({ contentType: "blog_article" }, HTML, VIEW.title)).toBe("analyse");
  });
});
