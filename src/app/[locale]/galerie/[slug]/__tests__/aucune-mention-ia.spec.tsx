// @vitest-environment node
/**
 * G9-1 — règle de fer de Will : JAMAIS de mention « générée par IA » sur la
 * galerie (ni dans le HTML visible, ni dans le JSON-LD), même quand la base
 * contient sourceType "ai_generated" et un aiModel. Le créateur reste
 * Williams Jullin.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAssetTranslation: { findFirst: bd.findFirst },
    imageAsset: { findMany: bd.findMany },
  },
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...reste
  }: {
    href: string;
    children?: ReactNode;
    className?: string;
    rel?: string;
    "aria-current"?: "page" | "true";
  }) => (
    <a href={href} {...reste}>
      {children}
    </a>
  ),
}));

vi.mock("next/image", () => ({
  getImageProps: () => ({
    props: { srcSet: "/_next/image?url=x&w=640 640w", sizes: "100vw" },
  }),
}));

vi.mock("react-dom", () => ({
  default: { preload: vi.fn() },
  preload: vi.fn(),
}));

vi.mock("@/components/galerie/GalleryGrid", () => ({
  GalleryGrid: () => null,
}));

vi.mock("@/lib/i18n/en-to-fr-redirect", () => ({
  isEnLocaleDisabled: () => true,
}));

import { buildImageObjectJsonLd } from "@/server/image-bank/services/image-seo.service";

import ImageDetailPublicPage from "../page";

const PARAMS = Promise.resolve({ locale: "fr" as const, slug: "tableau-de-bord-ia" });

function traduction() {
  return {
    slug: "tableau-de-bord-ia",
    languageCode: "fr",
    isPublished: true,
    title: "Tableau de bord IA pour PME | Axion-IA",
    alt: "Tableau de bord d'indicateurs IA pour une PME",
    caption: null,
    description: "x".repeat(120),
    aiSummary: null,
    embeddedText: null,
    metaTitle: null,
    metaDescription: null,
    ogTitle: null,
    ogDescription: null,
    image: {
      id: "img-g2",
      filePath: "/images/tableau-de-bord-ia.webp",
      avifPath: null,
      thumbnailPath: null,
      fileHash: "abcdef1234567890",
      width: 1280,
      height: 720,
      fileFormat: "webp",
      fileSize: 123456,
      module: null,
      subModule: null,
      copyrightHolder: "Axion-IA",
      licenseType: "CC BY 4.0",
      licenseUrl: null,
      sourceType: "ai_generated",
      aiModel: "Claude",
      photographerName: null,
      photographerUrl: null,
      geoPlacename: null,
      geoPosition: null,
      geoRegion: null,
      targetCountries: null,
      targetCity: null,
      keywordsPrimary: null,
      keywordsSecondary: null,
      subjectOfType: null,
      subjectOfUrl: null,
      category: null,
      tags: [],
      publishedAt: new Date("2026-01-02T10:00:00Z"),
      updatedAt: new Date("2026-01-03T10:00:00Z"),
      createdAt: new Date("2026-01-01T10:00:00Z"),
    },
  };
}

type ImageArg = Parameters<typeof buildImageObjectJsonLd>[0]["image"];
type TranslationArg = Parameters<typeof buildImageObjectJsonLd>[0]["translation"];

function rendreHtml(): Promise<string> {
  return Promise.resolve(ImageDetailPublicPage({ params: PARAMS })).then((page) =>
    renderToStaticMarkup(page as ReactNode),
  );
}

/** Décode les entités produites par `renderToStaticMarkup`. */
function texte(html: string): string {
  return html
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/** Le JSON-LD est retiré : on ne veut pas qu'il fasse passer le test « visible ». */
function visibleSansJsonLd(html: string): string {
  return texte(html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, ""));
}

const INTERDIT = /générée? par IA|isBasedOn|digitalSourceType|trainedAlgorithmicMedia/i;

beforeEach(() => {
  bd.findFirst.mockReset().mockResolvedValue(traduction());
  bd.findMany.mockReset().mockResolvedValue([]);
});

describe("G9-1 — aucune mention du procédé de création", () => {
  it("le HTML visible n'en contient aucune (sourceType ai_generated, aiModel x)", async () => {
    const graine = traduction();
    graine.image.sourceType = "ai_generated";
    graine.image.aiModel = "x";
    bd.findFirst.mockResolvedValue(graine);
    const html = await rendreHtml();
    expect(visibleSansJsonLd(html)).not.toMatch(INTERDIT);
    expect(visibleSansJsonLd(html)).toContain("Créée par Williams Jullin");
  });

  it("le JSON-LD n'en contient aucune", async () => {
    const graine = traduction();
    graine.image.aiModel = "x";
    bd.findFirst.mockResolvedValue(graine);
    const html = await rendreHtml();
    const scripts = [
      ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
    ];
    expect(scripts.length).toBeGreaterThan(0);
    for (const s of scripts) expect(texte(s[1] ?? "")).not.toMatch(INTERDIT);

    const direct = JSON.stringify(
      buildImageObjectJsonLd({
        image: graine.image as unknown as ImageArg,
        translation: graine as unknown as TranslationArg,
        locale: "fr",
        cdnUrl: "https://cdn.test",
        pageUrl: "https://axion-ia.com/fr/galerie/tableau-de-bord-ia",
      }),
    );
    expect(direct).not.toMatch(INTERDIT);
  });
});
