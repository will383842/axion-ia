// @vitest-environment node
/**
 * G9-3 — filet de lecture : une URL à nouveau slug trouve la fiche même si la base porte
 * encore l'ancien slug, sans jamais réécrire l'ancien slug (qui 301 vers le nouveau).
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { lireAvecFiletSlug } from "@/lib/galerie/filet-slug-g9-3";
import { RENOMMAGES_SLUG, cheminRedirectionGalerie } from "@/lib/galerie/redirections-g9-3";

const bd = vi.hoisted(() => ({
  traduction: vi.fn(),
  image: vi.fn(),
  images: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAssetTranslation: { findFirst: bd.traduction },
    imageAsset: { findFirst: bd.image, findMany: bd.images },
    imageDownloadLog: { create: vi.fn().mockResolvedValue({}) },
    $executeRaw: vi.fn().mockResolvedValue(1),
  },
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...reste }: { href: string; children?: ReactNode }) => (
    <a href={href} {...reste}>
      {children}
    </a>
  ),
}));
vi.mock("next/image", () => ({
  getImageProps: () => ({ props: { srcSet: "/_next/image?url=x&w=640 640w", sizes: "100vw" } }),
}));
vi.mock("react-dom", () => ({ default: { preload: vi.fn() }, preload: vi.fn() }));
vi.mock("@/components/galerie/GalleryGrid", () => ({ GalleryGrid: () => null }));
vi.mock("@/lib/i18n/en-to-fr-redirect", () => ({ isEnLocaleDisabled: () => true }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, remaining: 9, resetAt: 0 }),
}));
vi.mock("@/server/image-bank/utils/ip-hash", () => ({ hashImageBankIp: () => "hache" }));
vi.mock("node:fs/promises", () => ({
  default: { readFile: vi.fn().mockResolvedValue(Buffer.from("x")) },
}));

import ImageDetailPublicPage, { generateMetadata } from "../page";
import { GET } from "../telecharger/route";

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_: string, meta: unknown) => meta,
}));

const [ANCIEN, NOUVEAU] = Object.entries(RENOMMAGES_SLUG)[0] as [string, string];
const PARAMS = Promise.resolve({ locale: "fr" as const, slug: NOUVEAU });

const image = {
  id: "img-g93",
  filePath: "/images/visuel.webp",
  thumbnailPath: null,
  fileSize: 123456,
  sourceType: "ai_generated",
  aiModel: null,
  photographerUrl: null,
  geoPosition: null,
  geoRegion: null,
  targetCountries: null,
  targetCity: null,
  avifPath: null,
  fileHash: "abcdef1234567890",
  width: 1280,
  height: 720,
  fileFormat: "webp",
  module: null,
  subModule: null,
  copyrightHolder: "Axion-IA",
  licenseType: "CC BY 4.0",
  licenseUrl: null,
  photographerName: null,
  geoPlacename: null,
  keywordsPrimary: null,
  keywordsSecondary: null,
  subjectOfType: null,
  subjectOfUrl: null,
  category: null,
  tags: [],
  translations: [],
  watermarkEnabled: false,
  publishedAt: new Date("2026-01-02T10:00:00Z"),
  updatedAt: new Date("2026-01-03T10:00:00Z"),
  createdAt: new Date("2026-01-01T10:00:00Z"),
};

/** Base non renommée : seule la ligne à l'ancien slug existe. */
const ligne = {
  slug: ANCIEN,
  languageCode: "fr",
  isPublished: true,
  title: "Visuel de test",
  alt: "Visuel de test",
  caption: null,
  description: "x".repeat(120),
  aiSummary: null,
  embeddedText: null,
  metaTitle: null,
  metaDescription: null,
  ogTitle: null,
  ogDescription: null,
  image,
};

beforeEach(() => {
  bd.traduction
    .mockReset()
    .mockImplementation(async ({ where }: { where: { slug: string } }) =>
      where.slug === ANCIEN ? ligne : null,
    );
  bd.image
    .mockReset()
    .mockImplementation(
      async ({ where }: { where: { translations: { some: { slug: string } } } }) =>
        where.translations.some.slug === ANCIEN
          ? { ...image, translations: [{ slug: ANCIEN }] }
          : null,
    );
  bd.images.mockReset().mockResolvedValue([]);
});

describe("lireAvecFiletSlug", () => {
  it("ne relit pas quand le slug demandé existe", async () => {
    const lire = vi.fn(async (s: string) => s);
    expect(await lireAvecFiletSlug("fr", NOUVEAU, lire)).toEqual({
      ligne: NOUVEAU,
      filet: false,
    });
    expect(lire).toHaveBeenCalledTimes(1);
  });

  it("ne relit ni hors français, ni pour un slug inconnu ou hérité", async () => {
    for (const [locale, slug] of [
      ["en", NOUVEAU],
      ["fr", "slug-inconnu"],
      ["fr", "__proto__"],
    ] as const) {
      const lire = vi.fn(async () => null);
      expect(await lireAvecFiletSlug(locale, slug, lire)).toEqual({ ligne: null, filet: false });
      expect(lire).toHaveBeenCalledTimes(1);
    }
  });
});

describe("page galerie : nouveau slug, base encore à l'ancien", () => {
  it("rend la fiche et n'écrit que le nouveau slug (aucun lien vers un 301)", async () => {
    const page = await ImageDetailPublicPage({ params: PARAMS });
    const html = renderToStaticMarkup(page as ReactNode);
    expect(html).toContain(`/fr/galerie/${NOUVEAU}/telecharger`);
    expect(html).not.toContain(ANCIEN);
    expect(cheminRedirectionGalerie(`/fr/galerie/${NOUVEAU}`)).toBeNull();
  });

  it("canonique et og:url au nouveau slug", async () => {
    const meta = await generateMetadata({ params: PARAMS });
    expect(String(meta.alternates?.canonical)).toMatch(new RegExp(`/fr/galerie/${NOUVEAU}$`));
    expect(JSON.stringify(meta)).not.toContain(ANCIEN);
  });

  it("slug inconnu : toujours 404", async () => {
    await expect(
      ImageDetailPublicPage({
        params: Promise.resolve({ locale: "fr" as const, slug: "slug-inconnu" }),
      }),
    ).rejects.toThrow("404");
  });
});

describe("telecharger : nouveau slug, base encore à l'ancien", () => {
  const appeler = (slug: string) =>
    GET(new Request(`https://axion-ia.com/fr/galerie/${slug}/telecharger`) as never, {
      params: Promise.resolve({ locale: "fr" as const, slug }),
    });

  it("sert le fichier, nommé avec le nouveau slug", async () => {
    const reponse = await appeler(NOUVEAU);
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get("Content-Disposition")).toBe(
      `attachment; filename="${NOUVEAU}-lg.webp"`,
    );
  });

  it("slug inconnu : 404", async () => {
    expect((await appeler("slug-inconnu")).status).toBe(404);
  });
});
