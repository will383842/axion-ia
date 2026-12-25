import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: vi.fn() },
    articleTranslation: { findFirst: vi.fn() },
    contentCitation: { findMany: vi.fn(async () => []) },
  },
}));

import { prisma } from "@/lib/prisma";
import { loadGuideForView } from "../loader";

const findFirst = vi.mocked(prisma.articleTranslation.findFirst);
const DATE = new Date("2026-05-10");

function servir(body: string) {
  findFirst.mockResolvedValue({
    slug: "guide-x",
    title: "Guide",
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
}

const ANCIEN =
  '<h2 id="etape-1">Étape 1 : Cadrer</h2>\n<p>A.</p>\n\n<h2 id="etape-2">Étape 2 : Tester</h2>\n<p>B.</p>';
const MARQUE = ANCIEN.replace(/<h2 id="etape-(\d)"/g, '$& data-section="etape-guide"');

beforeEach(() => vi.clearAllMocks());

describe("loadGuideForView — étapes affichées", () => {
  it("guide sans marqueur : la vue est celle d'avant, sans le champ", async () => {
    servir(ANCIEN);
    const vue = await loadGuideForView("guide-x", "fr");
    expect(vue).not.toHaveProperty("etapesAffichees");
    expect(vue).toEqual({
      slug: "guide-x",
      title: "Guide",
      excerpt: "Résumé.",
      body: ANCIEN,
      publishedAt: DATE,
      updatedAt: DATE,
      tier: vue?.tier,
      steps: [],
      hasStructuredSteps: false,
      readingTimeMinutes: 1,
      faqItems: [],
      citations: [],
      featuredImage: null,
      featuredImageAlt: null,
      photographerName: null,
      photographerUrl: null,
      keyTakeaway: null,
      expertQuote: null,
    });
  });

  it("guide marqué : étapes lues, corps et champs existants inchangés", async () => {
    servir(MARQUE);
    const vue = await loadGuideForView("guide-x", "fr");
    expect(vue?.body).toBe(MARQUE);
    expect(vue?.steps).toEqual([]);
    expect(vue?.etapesAffichees?.map((e) => [e.nom, e.texte])).toEqual([
      ["Étape 1 : Cadrer", "A."],
      ["Étape 2 : Tester", "B."],
    ]);
  });

  it("ignore un titre marqué que la page n'affiche pas (commentaire HTML)", async () => {
    servir(`<p>Corps.</p><!-- <h2 data-section="etape-guide">Caché</h2> --><p>Fin.</p>`);
    expect(await loadGuideForView("guide-x", "fr")).not.toHaveProperty("etapesAffichees");
  });

  it("pas de champ quand la page affiche les étapes extraites à la place du corps", async () => {
    servir(
      `## Étape 1 : Cadrer le besoin\ntexte\n\n## Étape 2 : Tester un outil\ntexte\n\n<h2 data-section="etape-guide">X</h2><p>y</p>`,
    );
    const vue = await loadGuideForView("guide-x", "fr");
    expect(vue?.hasStructuredSteps).toBe(true);
    expect(vue).not.toHaveProperty("etapesAffichees");
  });
});
