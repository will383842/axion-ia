// @vitest-environment node
/**
 * Guides déjà publiés (corps sans `data-section="etape-guide"`) : la vue du chargeur et le
 * JSON-LD des deux rendus de la page restent ceux d'avant les guides H1 v1. Empreintes
 * calculées en exécutant ce test sur le code d'avant (commit 4c360027). Seule évolution voulue depuis :
 * le HowTo ne déclare plus de `totalTime` (c'était le temps de lecture) ; empreintes des 4 cas HowTo
 * recalculées, les autres sont d'origine.
 */
import { createHash } from "node:crypto";
import type { ReactNode } from "react";
import { prerender } from "react-dom/static";
import { beforeEach, describe, expect, it, vi } from "vitest";

const nouvelle = vi.hoisted(() => ({ actif: true }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    articleTranslation: { findFirst: vi.fn() },
    contentCitation: { findMany: vi.fn() },
  },
}));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: vi.fn(async () => nouvelle.actif),
  avecApercu: vi.fn(),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
  usePathname: () => "/",
  useRouter: () => ({}),
  redirect: vi.fn(),
  getPathname: () => "/",
}));
vi.mock("next-intl/server", () => ({
  setRequestLocale: vi.fn(),
  getLocale: async () => "fr",
  getTranslations: async () => (cle: string) => cle,
}));
vi.mock("next-intl", async (original) => ({
  ...(await original<typeof import("next-intl")>()),
  useTranslations: () => (cle: string) => cle,
  useLocale: () => "fr",
}));
vi.mock("@/server/content-gen/blog/loader", () => ({
  loadPeopleAlsoAsk: vi.fn(async () => []),
  loadAdjacentArticlesByType: vi.fn(async () => ({ prev: null, next: null })),
}));
vi.mock("@/server/content-gen/links/related-articles", () => ({
  findRelatedArticles: vi.fn(async () => []),
  segmentForArticleType: () => "blog",
}));
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({
  InfographiesDeLaPage: () => null,
}));
vi.mock("@/components/sections/LiensCommerciaux", () => ({ LiensCommerciaux: () => null }));
vi.mock("@/components/content-gen/ArticleNewsletterInline", () => ({
  ArticleNewsletterInline: () => null,
}));

import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/seo";
import { loadGuideForView } from "@/server/content-gen/guides/loader";
import GuidePiliersPage from "../page";

const DATE = new Date("2026-05-10T08:00:00Z");
const SOURCES =
  '<section id="sources-axion"><h2>Sources</h2><ul><li><a href="https://www.insee.fr/a">Insee</a></li></ul></section>';

const CORPS: Record<string, string> = {
  html: `<p>Intro.</p><h2 id="a">Cadrer</h2><p>Un.</p><h2 id="b">Tester</h2><p>Deux.</p><h2 id="c">Former</h2><p>Trois.</p>${SOURCES}`,
  "deux-titres": `<h2 id="etape-1">Étape 1 : Cadrer</h2><p>A.</p><h2 id="etape-2">Étape 2 : Tester</h2><p>B.</p>${SOURCES}`,
  markdown:
    "Une introduction assez longue pour être lue par le chargeur.\n\n## Étape 1 : Cadrer le besoin\nLister les irritants.\n\n## Étape 2 : Tester un outil\nUn essai court.",
  "liste-numerotee":
    "Une introduction assez longue pour être lue par le chargeur.\n\n1. Cadrer le besoin. Vite.\n2. Tester un outil. Bien.\n3. Former l'équipe. Toujours.",
  prose:
    "Un premier paragraphe en prose, sans balise ni liste.\n\nUn second paragraphe, tout aussi simple.",
  "mot-etape-guide": `<p>Le terme etape-guide est cité dans le texte.</p><h2>Cadrer</h2><p>data-section="etape-guide" en clair.</p>${SOURCES}`,
  vide: "",
};

const empreinte = (v: unknown) =>
  createHash("sha256")
    .update(JSON.stringify(v).replaceAll(SITE_URL, "SITE"))
    .digest("hex")
    .slice(0, 16);

async function jsonLdDeLaPage(): Promise<unknown[]> {
  const page = await GuidePiliersPage({
    params: Promise.resolve({ locale: "fr", slug: "guide-x" }),
  });
  const { prelude } = await prerender(page, {
    onError: (e) => {
      throw e;
    },
  });
  const html = await new Response(prelude).text();
  return [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(
    (m) => JSON.parse(m[1]!) as unknown,
  );
}

function servir(body: string, avecSources: boolean) {
  vi.mocked(prisma.articleTranslation.findFirst).mockResolvedValue({
    slug: "guide-x",
    title: "Mon guide",
    metaDescription: "Résumé.",
    body,
    bodyText: null,
    updatedAt: DATE,
    locale: "fr",
    article: {
      id: "a1",
      status: "published",
      templateVariant: "guide-pilier",
      publishedAt: DATE,
      createdAt: DATE,
      indexationTier: "tier_1_indexable",
      isNews: false,
    },
  } as never);
  vi.mocked(prisma.contentCitation.findMany).mockResolvedValue(
    (avecSources
      ? [{ externalReference: { title: "Insee", url: "https://www.insee.fr/a" } }]
      : []) as never,
  );
}

/** [vue, JSON-LD page v2027, JSON-LD ancienne page] */
const ATTENDU: Record<string, [string, string, string]> = {
  "html, sans sources en base": ["e5ea7c99dd8422b8", "35bd932c41b20bc2", "2d6e7636d97ec740"],
  "html, avec sources en base": ["1d4dd5622412cbdd", "35bd932c41b20bc2", "2d6e7636d97ec740"],
  "deux-titres, sans sources en base": ["1782516b9452678a", "35bd932c41b20bc2", "2d6e7636d97ec740"],
  "deux-titres, avec sources en base": ["1cdc9e73c82d06d6", "35bd932c41b20bc2", "2d6e7636d97ec740"],
  "markdown, sans sources en base": ["782480dd5bf8dc5b", "8225c9b7576272bd", "aa105ec26bd5e5ad"],
  "markdown, avec sources en base": ["ed95256917d7d661", "8225c9b7576272bd", "aa105ec26bd5e5ad"],
  "liste-numerotee, sans sources en base": [
    "694b44609af5d20f",
    "2efe4424afb1d633",
    "91709e558b245723",
  ],
  "liste-numerotee, avec sources en base": [
    "ad52be8e1db19076",
    "2efe4424afb1d633",
    "91709e558b245723",
  ],
  "prose, sans sources en base": ["64733f456b3c3dde", "35bd932c41b20bc2", "2d6e7636d97ec740"],
  "prose, avec sources en base": ["766abc5642838e61", "35bd932c41b20bc2", "2d6e7636d97ec740"],
  "mot-etape-guide, sans sources en base": [
    "7c0c450bf7783bc5",
    "35bd932c41b20bc2",
    "2d6e7636d97ec740",
  ],
  "mot-etape-guide, avec sources en base": [
    "da1242e7e8f2a879",
    "35bd932c41b20bc2",
    "2d6e7636d97ec740",
  ],
  "vide, sans sources en base": ["189201943803ad54", "35bd932c41b20bc2", "2d6e7636d97ec740"],
  "vide, avec sources en base": ["0009b3e96ec25e9b", "35bd932c41b20bc2", "2d6e7636d97ec740"],
};

beforeEach(() => {
  vi.stubEnv("BLOG_GABARITS_V2", "");
});

describe("guides déjà publiés : vue et JSON-LD identiques", () => {
  for (const [cas, body] of Object.entries(CORPS)) {
    for (const avecSources of [false, true]) {
      const nom = `${cas}, ${avecSources ? "avec" : "sans"} sources en base`;
      it(nom, async () => {
        servir(body, avecSources);
        const vue = await loadGuideForView("guide-x", "fr");
        expect(vue).not.toHaveProperty("etapesAffichees");
        nouvelle.actif = true;
        const v2027 = await jsonLdDeLaPage();
        nouvelle.actif = false;
        const ancienne = await jsonLdDeLaPage();
        expect(v2027.length).toBeGreaterThan(0);
        expect(ancienne.length).toBeGreaterThan(0);
        const obtenu = [empreinte(vue), empreinte(v2027), empreinte(ancienne)];
        expect(obtenu).toEqual(ATTENDU[nom]);
      });
    }
  }
});
