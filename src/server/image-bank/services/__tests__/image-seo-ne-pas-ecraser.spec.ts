// IMG-01 (refonte 2027, § 10.2) — l'enrichissement lancé par l'import n'écrase ni l'alt, ni le titre,
// ni la légende déjà posés sur la fiche. Seule une régénération demandée (`regenerate`) les remplace.
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  findUnique: vi.fn(),
  transaction: vi.fn(),
  upsert: vi.fn(),
  update: vi.fn(),
  findMany: vi.fn(),
  findTrad: vi.fn(),
}));

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create: mocks.create };
  },
}));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/env", () => ({
  env: { ANTHROPIC_API_KEY: "test", NEXT_PUBLIC_SITE_URL: "https://example.test" },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: { findUnique: mocks.findUnique },
    imageAssetTranslation: { findMany: mocks.findMany, findUnique: mocks.findTrad },
    $transaction: mocks.transaction,
  },
}));
vi.mock("../image-country-detector.service", () => ({
  ImageCountryDetectorService: class {
    detectAndSave = vi.fn();
  },
}));

import { ImageSeoEnrichmentService } from "../image-seo-enrichment.service";

const reponse = {
  content: [
    {
      type: "text",
      text: JSON.stringify({
        alt: "Dirigeant de TPE devant un tableau de bord de suivi des ventes",
        caption:
          "Un dirigeant de TPE consulte un tableau de bord de suivi des ventes dans un bureau lumineux, avec des indicateurs clairs.",
        description:
          "Un dirigeant de petite entreprise consulte un tableau de bord qui regroupe les ventes, les stocks et les relances clients. Les indicateurs sont lisibles d'un coup d'oeil et aident à décider vite, sans tableur compliqué.",
        keywords_primary: "tableau de bord pme",
        keywords_secondary: ["pilotage", "ventes", "indicateurs", "tpe", "dirigeant"],
        ai_summary: "Un dirigeant de TPE suit ses ventes sur un tableau de bord.",
        embed_title: "Tableau de bord de suivi des ventes",
        meta_title: "Tableau de bord de suivi des ventes pour TPE",
        meta_description:
          "Un dirigeant de TPE suit ses ventes, ses stocks et ses relances clients sur un tableau de bord clair, lisible et simple à utiliser au quotidien, sans formation.",
        embedded_text_caption: "",
      }),
    },
  ],
};

function fiche(surcharge: Record<string, unknown> = {}) {
  return {
    id: "img1",
    filePath: "gallery/a.avif",
    geoPosition: null,
    translations: [
      {
        languageCode: "fr",
        slug: "fiche-existante",
        title: "Titre écrit à la main",
        alt: "Alt écrit à la main pour la galerie",
        caption: "Légende écrite à la main",
        description: "Description existante",
        metaTitle: "Titre de page écrit à la main",
        ...surcharge,
      },
    ],
  };
}

function argsUpsert(): { update: Record<string, unknown> } {
  return mocks.upsert.mock.calls[0]?.[0] as { update: Record<string, unknown> };
}

describe("IMG-01 : l'enrichissement automatique n'écrase pas l'existant", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findUnique.mockResolvedValue(fiche());
    mocks.findMany.mockResolvedValue([]);
    mocks.findTrad.mockImplementation(async () => (await mocks.findUnique()).translations[0]);
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    mocks.create.mockResolvedValue(reponse);
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
      fn({
        imageAssetTranslation: { upsert: mocks.upsert },
        imageAsset: { update: mocks.update },
      }),
    );
  });

  it("mode auto : alt, légende, titre et titre de page déjà posés restent intacts", async () => {
    await new ImageSeoEnrichmentService().enrichAndSave({
      imageId: "img1",
      lang: "fr",
      mode: "auto",
    });
    const { update } = argsUpsert();
    expect(update).not.toHaveProperty("alt");
    expect(update).not.toHaveProperty("caption");
    expect(update).not.toHaveProperty("title");
    expect(update).not.toHaveProperty("metaTitle");
  });

  it("mode auto : un alt vide est rempli, un alt présent ne l'est pas", async () => {
    mocks.findUnique.mockResolvedValue(fiche({ alt: "", caption: "Légende écrite à la main" }));
    await new ImageSeoEnrichmentService().enrichAndSave({
      imageId: "img1",
      lang: "fr",
      mode: "auto",
    });
    const { update } = argsUpsert();
    expect(update.alt).toContain("tableau de bord");
    expect(update).not.toHaveProperty("caption");
  });

  it("mode regenerate : la régénération demandée remplace bien alt et légende", async () => {
    await new ImageSeoEnrichmentService().enrichAndSave({
      imageId: "img1",
      lang: "fr",
      mode: "regenerate",
    });
    const { update } = argsUpsert();
    expect(update.alt).toContain("tableau de bord");
    expect(update.caption).toContain("tableau de bord");
  });
});
