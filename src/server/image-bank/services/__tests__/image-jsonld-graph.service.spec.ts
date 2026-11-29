// @vitest-environment node
/**
 * G7 — GEO de la galerie : attribution et transparence IA dans le JSON-LD.
 *
 * Ce que ces tests verrouillent :
 *   - l'`ImageObject` de la page détail déclare `creator` comme `Person`
 *     Williams Jullin, avec l'`@id` canonique `FOUNDER_PERSON_ID` (le même que
 *     la fiche `/fr/equipe/williams`) — plus une Organization locale ;
 *   - `license`, `acquireLicensePage` et `creditText` sont présents ;
 *   - `digitalSourceType` vaut `trainedAlgorithmicMedia` sur TOUTES les images,
 *     y compris une ligne dont `sourceType`/`isAiGenerated` n'est pas marquée
 *     « IA » (la donnée d'import ne doit pas pouvoir retirer la mention) ;
 *   - le hub `ItemList` porte les mêmes faits sur chaque vignette.
 */
import { describe, expect, it } from "vitest";

import type { ImageAsset, ImageAssetTranslation } from "../../../../../prisma/generated/client";
import { FOUNDER, FOUNDER_PERSON_ID, founderUrl } from "@/lib/brand";
import { AI_DIGITAL_SOURCE_TYPE, DEFAULT_LICENSE_URL } from "../../constants";
import { buildGalleryHubGraph, buildImageDetailGraph } from "../image-jsonld-graph.service";

const NOW = new Date("2026-11-01T10:00:00.000Z");
const SLUG = "atelier-ia-entreprise";

function uneImage(overrides: Partial<ImageAsset> = {}): ImageAsset {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    categoryId: null,
    filePath: `/images/${SLUG}.webp`,
    thumbnailPath: null,
    avifPath: null,
    lqipDataUri: null,
    fileFormat: "webp",
    fileSize: 123_456,
    width: 1600,
    height: 900,
    orientation: "landscape",
    aspectRatio: "16:9",
    srcset: null,
    fileHash: null,
    slug: SLUG,
    keywordsPrimary: "IA",
    keywordsSecondary: [],
    seoScore: 90,
    targetCountries: ["FR"],
    targetLanguages: ["fr"],
    geoRegion: null,
    geoPlacename: null,
    geoPosition: null,
    licenseType: "cc-by-4.0",
    licenseUrl: DEFAULT_LICENSE_URL,
    copyrightHolder: "Axion-IA",
    photographerName: null,
    photographerUrl: null,
    sourceUrl: null,
    sourceType: "photo",
    aiModel: null,
    viewCount: 0,
    downloadCount: 0,
    embedCount: 0,
    isActive: true,
    isFeatured: false,
    sortOrder: 0,
    publishedAt: NOW,
    module: null,
    subModule: null,
    targetEntity: null,
    targetCity: null,
    targetRegion: null,
    targetSize: null,
    targetPersona: null,
    targetSector: null,
    targetTechno: null,
    targetFormat: null,
    targetDuration: null,
    subjectOfUrl: null,
    subjectOfType: null,
    isAiGenerated: false,
    requiresHumanReview: false,
    requiresHumanTaxonomy: false,
    watermarkEnabled: false,
    pHash: null,
    customXmpData: null,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    ...overrides,
  } as unknown as ImageAsset;
}

function uneTraduction(overrides: Partial<ImageAssetTranslation> = {}): ImageAssetTranslation {
  return {
    id: 1,
    imageId: "11111111-1111-1111-1111-111111111111",
    languageCode: "fr",
    title: "Atelier IA en entreprise",
    slug: SLUG,
    alt: "Un atelier IA réunit une équipe autour d'un tableau blanc",
    caption: "Atelier IA en entreprise.",
    description: "Une équipe d'entreprise travaille avec un consultant IA.",
    metaTitle: "Atelier IA en entreprise",
    metaDescription: "Atelier IA en entreprise.",
    ogTitle: null,
    ogDescription: null,
    aiSummary: null,
    embedTitle: null,
    embeddedText: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  } as ImageAssetTranslation;
}

function imageObjectDuGraphe(graph: {
  "@graph": Array<Record<string, unknown> & { "@type": string }>;
}): Record<string, unknown> {
  const node = graph["@graph"].find((n) => n["@type"] === "ImageObject");
  expect(node, "nœud ImageObject introuvable").toBeDefined();
  return node as Record<string, unknown>;
}

describe("ImageObject — page détail /galerie/[slug]", () => {
  const pageUrl = `https://axion-ia.com/fr/galerie/${SLUG}`;

  function construire(overrides: Partial<ImageAsset> = {}) {
    return buildImageDetailGraph({
      image: uneImage(overrides),
      translation: uneTraduction(),
      locale: "fr",
      cdnUrl: "https://axion-ia.com",
      pageUrl,
      breadcrumb: [
        { name: "Accueil", url: "https://axion-ia.com/fr" },
        { name: "Banque d'images", url: "https://axion-ia.com/fr/galerie" },
        { name: "Atelier IA en entreprise", url: pageUrl },
      ],
    });
  }

  it("déclare Williams Jullin comme créateur Person avec l'@id canonique", () => {
    const imageObject = imageObjectDuGraphe(construire());

    expect(imageObject.creator).toEqual({
      "@type": "Person",
      "@id": FOUNDER_PERSON_ID,
      name: FOUNDER.fullName,
      url: founderUrl(),
    });
  });

  it("déclare la licence CC BY 4.0, la page d'acquisition et le crédit", () => {
    const imageObject = imageObjectDuGraphe(construire());

    expect(imageObject.license).toBe(DEFAULT_LICENSE_URL);
    expect(imageObject.acquireLicensePage).toMatch(new RegExp(`/fr/galerie/${SLUG}$`));
    expect(imageObject.creditText).toBe("Axion-IA");
  });

  it("marque TOUTE image comme générée par IA (même sourceType « photo »)", () => {
    const imageObject = imageObjectDuGraphe(
      construire({ sourceType: "photo", isAiGenerated: false, aiModel: null }),
    );

    expect(imageObject.digitalSourceType).toBe(AI_DIGITAL_SOURCE_TYPE);
    expect(imageObject.digitalSourceType).toBe(
      "https://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia",
    );
  });

  it("une image explicitement IA garde le créateur Person et documente l'outil", () => {
    const imageObject = imageObjectDuGraphe(
      construire({ sourceType: "ai_generated", isAiGenerated: true, aiModel: "gpt-image-1" }),
    );

    expect(imageObject.creator).toMatchObject({ "@type": "Person", "@id": FOUNDER_PERSON_ID });
    expect(imageObject.isBasedOn).toMatchObject({
      "@type": "SoftwareApplication",
      name: "gpt-image-1",
    });
    expect(imageObject.digitalSourceType).toBe(AI_DIGITAL_SOURCE_TYPE);
  });
});

describe("ItemList — hub /fr/galerie", () => {
  const graph = buildGalleryHubGraph({
    locale: "fr",
    pageUrl: "https://axion-ia.com/fr/galerie",
    totalImages: 2,
    images: [
      { id: "a", slug: "image-a", width: 1600, height: 900 },
      { id: "b", slug: "image-b", width: 1200, height: 800 },
    ],
    breadcrumb: [
      { name: "Accueil", url: "https://axion-ia.com/fr" },
      { name: "Banque d'images", url: "https://axion-ia.com/fr/galerie" },
    ],
  });

  it("porte l'attribution et la transparence IA sur chaque ImageObject listé", () => {
    const itemList = graph["@graph"].find((n) => n["@type"] === "ItemList") as
      { itemListElement: Array<{ item: Record<string, unknown> }> } | undefined;
    expect(itemList).toBeDefined();
    expect(itemList?.itemListElement.length).toBe(2);

    for (const { item } of itemList?.itemListElement ?? []) {
      expect(item["@type"]).toBe("ImageObject");
      expect(item.creator).toEqual({
        "@type": "Person",
        "@id": FOUNDER_PERSON_ID,
        name: FOUNDER.fullName,
        url: founderUrl(),
      });
      expect(item.license).toBe(DEFAULT_LICENSE_URL);
      expect(item.acquireLicensePage).toMatch(/\/fr\/galerie\/image-[ab]$/);
      expect(item.creditText).toBe("Axion-IA");
      expect(item.digitalSourceType).toBe(AI_DIGITAL_SOURCE_TYPE);
    }
  });
});
