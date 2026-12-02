import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  findUnique: vi.fn(),
  transaction: vi.fn(),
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
  env: { ANTHROPIC_API_KEY: "test", NEXT_PUBLIC_SITE_URL: "https://example.test" },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: { findUnique: mocks.findUnique },
    $transaction: mocks.transaction,
  },
}));
vi.mock("../image-country-detector.service", () => ({
  ImageCountryDetectorService: class {
    detectAndSave = vi.fn();
  },
}));

import { ImageSeoEnrichmentService } from "../image-seo-enrichment.service";

function reponse(surcharge: Record<string, unknown> = {}) {
  const base = {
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
    ...surcharge,
  };
  return { content: [{ type: "text", text: JSON.stringify(base) }] };
}

const input = { imageId: "img1", lang: "fr", mode: "regenerate" } as never;

describe("ImageSeoEnrichmentService : promesses interdites", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findUnique.mockResolvedValue({
      id: "img1",
      filePath: "gallery/a.avif",
      translations: [],
      geoPosition: null,
    });
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
      fn({
        imageAssetTranslation: { upsert: mocks.upsert },
        imageAsset: { update: mocks.update },
      }),
    );
  });

  it("rejette un alt contenant « 490 € » et n'écrit rien", async () => {
    mocks.create.mockResolvedValue(
      reponse({ alt: "Audit IA pour dirigeant de TPE à 490 € avec tableau de bord" }),
    );
    await expect(new ImageSeoEnrichmentService().enrichAndSave(input)).rejects.toThrow(
      /Promesse interdite.*alt/,
    );
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("vide embeddedText si la transcription contient un prix, sans rejeter le reste", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    mocks.create.mockResolvedValue(
      reponse({ embedded_text_caption: "Économisez 8 400 €/an - Garantie - le meilleur" }),
    );
    await new ImageSeoEnrichmentService().enrichAndSave(input);
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    const args = mocks.upsert.mock.calls[0]?.[0] as {
      update: Record<string, unknown>;
      create: Record<string, unknown>;
    };
    expect(args.update).not.toHaveProperty("embeddedText");
    expect(args.create).not.toHaveProperty("embeddedText");
    expect(args.create.alt).toContain("tableau de bord");
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("garde embeddedText quand la transcription est propre", async () => {
    mocks.create.mockResolvedValue(reponse({ embedded_text_caption: "Tableau de bord ventes" }));
    await new ImageSeoEnrichmentService().enrichAndSave(input);
    const args = mocks.upsert.mock.calls[0]?.[0] as { update: Record<string, unknown> };
    expect(args.update.embeddedText).toBe("Tableau de bord ventes");
  });
});
