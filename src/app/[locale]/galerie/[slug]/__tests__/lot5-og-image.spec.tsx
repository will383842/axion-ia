// @vitest-environment node
/**
 * Audit galerie, lot 5 : `og:image` déclarée à sa taille réelle (largeur, hauteur, type),
 * et non plus toujours « 1200 × 630 ».
 */
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ findFirst: vi.fn(), findMany: vi.fn() }));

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
  default: ({ href, children }: { href: string; children?: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("next/image", () => ({
  getImageProps: () => ({ props: { srcSet: "/x 640w", sizes: "100vw" } }),
}));
vi.mock("react-dom", () => ({ default: { preload: vi.fn() }, preload: vi.fn() }));
vi.mock("@/components/galerie/GalleryGrid", () => ({ GalleryGrid: () => null }));
vi.mock("@/lib/i18n/en-to-fr-redirect", () => ({ isEnLocaleDisabled: () => true }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_: string, meta: unknown) => meta,
}));

import { generateMetadata } from "../page";

const PARAMS = Promise.resolve({ locale: "fr" as const, slug: "carre-ia" });

function ligne(image: Record<string, unknown>) {
  return {
    slug: "carre-ia",
    languageCode: "fr",
    isPublished: true,
    title: "Carré IA",
    alt: "Un carré",
    caption: null,
    description: "x".repeat(120),
    aiSummary: null,
    embeddedText: null,
    metaTitle: null,
    metaDescription: null,
    ogTitle: null,
    ogDescription: null,
    image: {
      id: "img-og",
      filePath: "/images/carre-ia.png",
      avifPath: null,
      thumbnailPath: null,
      fileHash: null,
      width: 1080,
      height: 1080,
      fileFormat: "png",
      module: "audits",
      keywordsPrimary: null,
      keywordsSecondary: null,
      tags: [],
      translations: [],
      publishedAt: new Date("2026-01-02T10:00:00Z"),
      updatedAt: new Date("2026-01-03T10:00:00Z"),
      createdAt: new Date("2026-01-01T10:00:00Z"),
      ...image,
    },
  };
}

beforeEach(() => {
  bd.findFirst.mockReset();
  bd.findMany.mockReset().mockResolvedValue([]);
});

describe("og:image : taille réelle", () => {
  it("image 1080 × 1080 : déclarée 1080 × 1080, type du fichier", async () => {
    bd.findFirst.mockResolvedValue(ligne({}));
    const meta = await generateMetadata({ params: PARAMS });
    const og = (meta.openGraph?.images as Array<Record<string, unknown>>)[0];
    expect(og).toMatchObject({ width: 1080, height: 1080, type: "image/png" });
  });

  it("WebP 1200 × 675 : 1200 × 675, image/webp", async () => {
    bd.findFirst.mockResolvedValue(
      ligne({ filePath: "/images/x.webp", width: 1200, height: 675, fileFormat: "webp" }),
    );
    const meta = await generateMetadata({ params: PARAMS });
    const og = (meta.openGraph?.images as Array<Record<string, unknown>>)[0];
    expect(og).toMatchObject({ width: 1200, height: 675, type: "image/webp" });
  });
});
