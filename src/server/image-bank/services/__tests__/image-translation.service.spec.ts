import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  findUnique: vi.fn(),
  upsert: vi.fn(),
  update: vi.fn(),
}));

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create: mocks.create };
  },
}));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/env", () => ({
  env: {
    ANTHROPIC_API_KEY: "test",
    NEXT_PUBLIC_SITE_URL: "https://example.test",
    NODE_ENV: "production",
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: { findUnique: mocks.findUnique, update: mocks.update },
    imageAssetTranslation: { upsert: mocks.upsert },
  },
}));

import { ImageTranslationService } from "../image-translation.service";

function reponse(surcharge: Record<string, unknown> = {}) {
  const base = {
    title: "Dirigeant de TPE devant un tableau de bord",
    slug: "dirigeant-tpe-tableau-de-bord",
    alt: "Dirigeant de TPE devant un tableau de bord de suivi des ventes",
    caption: "Un dirigeant de TPE consulte un tableau de bord.",
    description: "Un dirigeant consulte ses indicateurs de ventes.",
    meta_title: "Tableau de bord pour TPE",
    meta_description: "Un dirigeant de TPE suit ses ventes sur un tableau de bord clair.",
    og_title: "Tableau de bord TPE",
    og_description: "Suivi des ventes",
    ai_summary: "Un dirigeant de TPE suit ses ventes.",
    embed_title: "Tableau de bord",
    ...surcharge,
  };
  return { content: [{ type: "text", text: JSON.stringify(base) }] };
}

const input = {
  imageId: "img1",
  sourceLang: "fr",
  targetLang: "en",
  imageUrl: "https://example.test/a.webp",
} as never;

describe("ImageTranslationService : promesses interdites", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    mocks.findUnique.mockResolvedValue({
      id: "img1",
      filePath: "gallery/a.avif",
      sourceType: "photo",
      aiModel: null,
      targetCountries: [],
      geoPlacename: null,
      keywordsPrimary: null,
      translations: [
        {
          languageCode: "fr",
          slug: "source",
          title: "Source",
          alt: "Source",
          caption: null,
          description: null,
          metaTitle: null,
          metaDescription: null,
          aiSummary: null,
        },
      ],
    });
  });

  it("rejette un alt contenant un prix et n'écrit rien en base", async () => {
    mocks.create.mockResolvedValue(
      reponse({ alt: "Audit IA pour dirigeant de TPE à 490 € avec tableau de bord" }),
    );
    await expect(new ImageTranslationService().translateAndSave(input)).rejects.toThrow(
      /Promesse interdite.*alt/,
    );
    expect(mocks.upsert).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("rejette une description « ROI garanti » et n'écrit rien en base", async () => {
    mocks.create.mockResolvedValue(reponse({ description: "ROI garanti pour votre PME" }));
    await expect(new ImageTranslationService().translateAndSave(input)).rejects.toThrow(
      /Promesse interdite.*description/,
    );
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("écrit en base quand le texte est propre", async () => {
    mocks.create.mockResolvedValue(reponse());
    await new ImageTranslationService().translateAndSave(input);
    expect(mocks.upsert).toHaveBeenCalledTimes(1);
  });
});
