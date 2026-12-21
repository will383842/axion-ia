// @vitest-environment node
/**
 * Photo du fondateur cachée de Google, interrupteur de la refonte (galerie-fiche) ALLUMÉ puis ÉTEINT :
 * même règle dans les deux versions : noindex, aucun bouton ni lien de téléchargement ou d'intégration,
 * JSON-LD sans licence de réutilisation.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refonte = vi.hoisted(() => ({ nouvelle: true }));
const bd = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findMany: vi.fn(),
  imageFindFirst: vi.fn(),
  telechargements: vi.fn(),
}));

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => refonte.nouvelle,
  avecApercu: (_: string, meta: unknown) => meta,
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAssetTranslation: { findFirst: bd.findFirst },
    imageAsset: { findMany: bd.findMany, findFirst: bd.imageFindFirst },
    imageDownloadLog: { create: bd.telechargements },
    $executeRaw: async () => 1,
  },
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, remaining: 9, resetAt: Date.now() + 1000 }),
}));
vi.mock("@/lib/client-ip", () => ({ ipDepuisEntetes: () => "127.0.0.1" }));
vi.mock("@/server/image-bank/utils/ip-hash", () => ({ hashImageBankIp: () => "h" }));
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
vi.mock("@/lib/galerie/filet-slug-g9-3", () => ({
  lireAvecFiletSlug: async (_l: string, _s: string, lire: (s: string) => Promise<unknown>) => ({
    ligne: await lire("x"),
    filet: false,
  }),
}));

import ImageDetailPublicPage, { generateMetadata } from "../page";

const SLUG = "axion-ia-williams-jullin-reunion-dirigeant";

function traduction(slug: string, licenseType: string) {
  return {
    slug,
    languageCode: "fr",
    isPublished: true,
    title: "Réunion de dirigeant | Axion-IA",
    alt: "Réunion de dirigeant",
    caption: null,
    description: "x".repeat(120),
    aiSummary: null,
    embeddedText: null,
    metaTitle: null,
    metaDescription: null,
    ogTitle: null,
    ogDescription: null,
    faq: null,
    image: {
      id: "img-f",
      slug,
      filePath: `images/${slug}.webp`,
      avifPath: `images/${slug}.avif`,
      thumbnailPath: null,
      fileHash: "abcdef1234567890",
      width: 1280,
      height: 720,
      fileFormat: "webp",
      fileSize: 123456,
      module: "interventions",
      subModule: null,
      copyrightHolder: "Axion IA SAS",
      licenseType,
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      sourceType: "photo",
      aiModel: null,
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
      translations: [{ languageCode: "fr", slug }],
      watermarkEnabled: false,
      publishedAt: new Date("2026-01-02T10:00:00Z"),
      updatedAt: new Date("2026-01-03T10:00:00Z"),
      createdAt: new Date("2026-01-01T10:00:00Z"),
    },
  };
}

async function rendre(slug: string, licenseType: string) {
  bd.findFirst.mockResolvedValue(traduction(slug, licenseType));
  const html = renderToStaticMarkup(
    (await ImageDetailPublicPage({
      params: Promise.resolve({ locale: "fr" as const, slug }),
    })) as ReactNode,
  );
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  return {
    visible: html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, ""),
    jsonld: m?.[1] ?? "",
  };
}

beforeEach(() => {
  bd.findFirst.mockReset();
  bd.findMany.mockReset().mockResolvedValue([]);
  bd.imageFindFirst.mockReset();
  bd.telechargements.mockReset();
});

beforeEach(() => {
  bd.findFirst.mockReset();
  bd.findMany.mockReset().mockResolvedValue([]);
  bd.imageFindFirst.mockReset();
  bd.telechargements.mockReset();
});

describe.each([
  ["allumé (fiche v2027)", true],
  ["éteint (ancienne fiche)", false],
])("interrupteur de la refonte %s", (_nom, nouvelle) => {
  beforeEach(() => {
    refonte.nouvelle = nouvelle;
  });

  it("noindex, la fiche reste servie", async () => {
    bd.findFirst.mockResolvedValue(traduction(SLUG, "CC BY 4.0"));
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: "fr" as const, slug: SLUG }),
    });
    expect((meta.robots as { index: boolean }).index).toBe(false);
    await expect(rendre(SLUG, "CC BY 4.0")).resolves.toBeDefined();
  });

  it.each(["CC BY 4.0", "all-rights-reserved"])(
    "aucun bouton ni lien de téléchargement ou d'intégration (%s)",
    async (licence) => {
      const { visible } = await rendre(SLUG, licence);
      expect(visible).not.toMatch(/telecharger|\/download|download=|\sdownload[\s>]/i);
      expect(visible).not.toMatch(/Télécharger|Download|Intégrer|Embed/);
      expect(visible).toContain("Droits");
    },
  );

  it("ni invitation à réutiliser ; JSON-LD sans licence de réutilisation", async () => {
    const { visible, jsonld } = await rendre(SLUG, "CC BY 4.0");
    expect(visible).not.toMatch(/librement|creativecommons|Licence et citation/i);
    expect(jsonld).not.toMatch(/creativecommons|librement/i);
    expect(jsonld).not.toContain('"license"');
    expect(jsonld).not.toContain("acquireLicensePage");
    expect(jsonld).not.toContain("isAccessibleForFree");
  });

  it("une autre image garde ses boutons de téléchargement", async () => {
    const autre = "axion-ia-audit-ia-methode-5-etapes-analyse-roi-recommandations-infographie";
    const { visible } = await rendre(autre, "CC BY 4.0");
    expect(visible).toContain("Télécharger JPG");
  });
});
