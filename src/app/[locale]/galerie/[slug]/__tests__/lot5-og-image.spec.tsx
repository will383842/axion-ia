// @vitest-environment node
/**
 * `og:image` et `twitter:image` : taille réelle du fichier déclaré (audit galerie, lot 5), et carte de partage
 * 1200 × 630 pour les formats que les réseaux couperaient. Le JSON-LD garde le vrai fichier.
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

type Og = Record<string, unknown> & { url: string };

async function partage(image: Record<string, unknown>) {
  bd.findFirst.mockResolvedValue(ligne(image));
  const meta = await generateMetadata({ params: PARAMS });
  return {
    og: (meta.openGraph?.images as Og[])[0] as Og,
    twitter: (meta.twitter?.images as string[])[0],
  };
}

describe("image de partage", () => {
  it.each([
    ["carré", { width: 1080, height: 1080 }],
    ["affiche", { width: 900, height: 1600 }],
    ["bannière 16:9", { width: 1920, height: 1080 }],
    ["importée, carrée", { filePath: "/image-bank/img-og/image-lg.webp" }],
  ])("%s : carte 1200 × 630, la même pour og et twitter", async (_, image) => {
    const { og, twitter } = await partage(image);
    expect(og).toMatchObject({ width: 1200, height: 630, type: "image/jpeg", alt: "Un carré" });
    expect(og.url).toMatch(/\/api\/og\/galerie\/carre-ia\.jpg\?v=/);
    expect(twitter).toBe(og.url);
  });

  it("déjà au format 1200 × 630 : le vrai fichier, à sa taille et à son type", async () => {
    const fichier = { filePath: "/images/x.webp", fileFormat: "webp" };
    const { og, twitter } = await partage({ ...fichier, width: 2400, height: 1260 });
    expect(og).toMatchObject({ width: 2400, height: 1260, type: "image/webp" });
    expect(og.url).toMatch(/\/images\/x\.webp$/);
    expect(twitter).toBe(og.url);
  });

  it("importée, déjà au format : la variante `og.webp`", async () => {
    const { og } = await partage({
      filePath: "/image-bank/img-og/image-lg.webp",
      width: 1200,
      height: 630,
    });
    expect(og.url).toMatch(/\/image-bank\/img-og\/og\.webp$/);
    expect(og).toMatchObject({ width: 1200, height: 630 });
  });
});
