import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  findUnique: vi.fn(),
  transaction: vi.fn(),
  upsert: vi.fn(),
  update: vi.fn(),
  findMany: vi.fn(),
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
    imageAssetTranslation: { findMany: mocks.findMany },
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
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    mocks.findUnique.mockResolvedValue({
      id: "img1",
      filePath: "gallery/a.avif",
      translations: [],
      geoPosition: null,
    });
    mocks.findMany.mockResolvedValue([]);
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
    expect(args.update.embeddedText).toBeNull();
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

  it("écrit embeddedText: null quand la transcription interdite est vidée (update seulement)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    mocks.create.mockResolvedValue(reponse({ embedded_text_caption: "Audit dès 490 €" }));
    await new ImageSeoEnrichmentService().enrichAndSave(input);
    const args = mocks.upsert.mock.calls[0]?.[0] as {
      update: Record<string, unknown>;
      create: Record<string, unknown>;
    };
    expect(args.update).toHaveProperty("embeddedText", null);
    expect(args.create).not.toHaveProperty("embeddedText");
    warn.mockRestore();
  });

  it("ne touche pas embeddedText quand le modèle ne renvoie aucun texte", async () => {
    mocks.create.mockResolvedValue(reponse({ embedded_text_caption: "" }));
    await new ImageSeoEnrichmentService().enrichAndSave(input);
    const args = mocks.upsert.mock.calls[0]?.[0] as { update: Record<string, unknown> };
    expect(args.update).not.toHaveProperty("embeddedText");
  });

  it("rejette un mot-clé principal contenant un prix et n'écrit rien", async () => {
    mocks.create.mockResolvedValue(reponse({ keywords_primary: "audit ia à 490 €" }));
    await expect(new ImageSeoEnrichmentService().enrichAndSave(input)).rejects.toThrow(
      /Promesse interdite.*keywordsPrimary/,
    );
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejette un mot-clé secondaire promettant un résultat et n'écrit rien", async () => {
    mocks.create.mockResolvedValue(
      reponse({ keywords_secondary: ["pilotage", "ventes", "ROI garanti", "tpe", "dirigeant"] }),
    );
    await expect(new ImageSeoEnrichmentService().enrichAndSave(input)).rejects.toThrow(
      /Promesse interdite.*keywordsSecondary/,
    );
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("accepte la première génération d'une photo de Grenoble, aucun lieu encore enregistré", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ json: async () => [] }));
    mocks.create.mockResolvedValue(
      reponse({
        alt: "Dirigeant de TPE devant un tableau de bord à Grenoble",
        geo_placename: "Grenoble",
      }),
    );
    await new ImageSeoEnrichmentService().enrichAndSave(input);
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("cite le texte refusé et le champ dans l'erreur", async () => {
    mocks.create.mockResolvedValue(reponse({ keywords_primary: "audit ia à 490 €" }));
    await expect(new ImageSeoEnrichmentService().enrich(input)).rejects.toThrow(
      /keywordsPrimary : « audit ia à 490 € »/,
    );
  });

  it("le lieu enregistré gagne sur le lieu déduit par le modèle", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "img1",
      filePath: "gallery/a.avif",
      translations: [],
      geoPosition: "45.7640;4.8357",
      geoPlacename: "Lyon",
    });
    mocks.create.mockResolvedValue(
      reponse({
        alt: "Dirigeant de TPE devant un tableau de bord à Grenoble",
        geo_placename: "Grenoble",
      }),
    );
    await expect(new ImageSeoEnrichmentService().enrichAndSave(input)).rejects.toThrow(
      /Promesse interdite.*alt/,
    );
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("refuse Grenoble hors fiche Grenoble, l'accepte sur la fiche Grenoble", async () => {
    mocks.create.mockResolvedValue(
      reponse({ alt: "Dirigeant de TPE devant un tableau de bord à Grenoble" }),
    );
    await expect(new ImageSeoEnrichmentService().enrichAndSave(input)).rejects.toThrow(
      /Promesse interdite.*alt/,
    );
    mocks.findUnique.mockResolvedValue({
      id: "img1",
      filePath: "gallery/a.avif",
      translations: [],
      geoPosition: null,
      geoPlacename: "Grenoble",
    });
    await new ImageSeoEnrichmentService().enrichAndSave(input);
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
  });
});

describe("anti-doublon avant écriture (aucun appel API réel)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findUnique.mockResolvedValue({
      id: "img1",
      filePath: "gallery/a.avif",
      translations: [],
      geoPosition: null,
    });
    mocks.findMany.mockResolvedValue([]);
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
      fn({
        imageAssetTranslation: { upsert: mocks.upsert },
        imageAsset: { update: mocks.update },
      }),
    );
  });

  it("refuse un titre déjà porté par une autre fiche et n'écrit rien", async () => {
    mocks.create.mockResolvedValue(reponse());
    mocks.findMany.mockResolvedValue([
      {
        slug: "autre",
        title: "TABLEAU DE BORD de suivi des ventes pour TPE !",
        metaTitle: null,
        metaDescription: null,
      },
    ]);
    await expect(new ImageSeoEnrichmentService().enrichAndSave(input)).rejects.toThrow(
      /Doublon : titre identique.*autre/,
    );
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("refuse une description courte déjà portée par une autre fiche", async () => {
    const r = reponse();
    mocks.create.mockResolvedValue(r);
    const meta = (JSON.parse(r.content[0]!.text) as { meta_description: string }).meta_description;
    mocks.findMany.mockResolvedValue([
      { slug: "autre", title: "Autre titre", metaTitle: null, metaDescription: meta },
    ]);
    await expect(new ImageSeoEnrichmentService().enrichAndSave(input)).rejects.toThrow(
      /Doublon : description courte/,
    );
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("refuse une variante de ponctuation/casse, et ne filtre pas en SQL par égalité", async () => {
    mocks.create.mockResolvedValue(reponse());
    mocks.findMany.mockResolvedValue([
      {
        slug: "autre",
        title: "tableau de bord, de suivi des ventes pour tpe",
        metaTitle: null,
        metaDescription: null,
      },
    ]);
    const err = await new ImageSeoEnrichmentService().enrichAndSave(input).catch((e) => e);
    expect(err.name).toBe("UnrecoverableError");
    expect(err.message).toMatch(/Doublon : titre identique/);
    const arg = mocks.findMany.mock.calls.at(-1)![0];
    expect(JSON.stringify(arg.where)).not.toMatch(/equals|OR/);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("écrit quand aucune autre fiche ne porte le même texte", async () => {
    mocks.create.mockResolvedValue(reponse());
    await new ImageSeoEnrichmentService().enrichAndSave(input);
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
  });
});
