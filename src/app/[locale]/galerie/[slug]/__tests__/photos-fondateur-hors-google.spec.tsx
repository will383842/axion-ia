// @vitest-environment node
/**
 * Fiche d'une photo du fondateur cachée de Google : en 200, noindex, sans bouton ni lien de
 * téléchargement, sans invitation à réutiliser (visible, FAQ, JSON-LD). Route `telecharger` : 404.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findMany: vi.fn(),
  imageFindFirst: vi.fn(),
  telechargements: vi.fn(),
}));

// Interrupteur éteint : la fiche ancienne (l'interrupteur allumé est dans photos-fondateur-interrupteur.spec.tsx).
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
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
import { GET } from "../telecharger/route";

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

describe("fiche d'une photo du fondateur", () => {
  it.each(["CC BY 4.0", "all-rights-reserved"])(
    "noindex et 200, quelle que soit la licence en base (%s)",
    async (licence) => {
      bd.findFirst.mockResolvedValue(traduction(SLUG, licence));
      const meta = await generateMetadata({
        params: Promise.resolve({ locale: "fr" as const, slug: SLUG }),
      });
      expect((meta.robots as { index: boolean }).index).toBe(false);
      await expect(rendre(SLUG, licence)).resolves.toBeDefined();
    },
  );

  it.each(["CC BY 4.0", "all-rights-reserved"])(
    "aucun bouton ni lien de téléchargement ou d'intégration (%s)",
    async (licence) => {
      const { visible } = await rendre(SLUG, licence);
      expect(visible).not.toMatch(/telecharger|\/download|download=|\sdownload[\s>]/i);
      expect(visible).not.toMatch(/Télécharger|Download|Intégrer|Embed/);
      expect(visible).toContain("Droits et crédit");
    },
  );

  it("ni invitation à réutiliser, ni licence libre, visible ou en FAQ", async () => {
    const { visible, jsonld } = await rendre(SLUG, "CC BY 4.0");
    expect(visible).not.toMatch(/librement|creativecommons|Licence et citation/i);
    expect(jsonld).not.toMatch(/creativecommons|Oui,|librement/i);
  });

  it("JSON-LD : ni license, ni acquireLicensePage, ni isAccessibleForFree", async () => {
    const { jsonld } = await rendre(SLUG, "CC BY 4.0");
    expect(jsonld).not.toContain('"license"');
    expect(jsonld).not.toContain("acquireLicensePage");
    expect(jsonld).not.toContain("isAccessibleForFree");
  });

  it("une autre image garde ses boutons et son JSON-LD de licence", async () => {
    const autre = "axion-ia-audit-ia-methode-5-etapes-analyse-roi-recommandations-infographie";
    const { visible, jsonld } = await rendre(autre, "CC BY 4.0");
    expect(visible).toContain("Télécharger JPG");
    expect(jsonld).toContain("acquireLicensePage");
  });
});

describe("route telecharger", () => {
  it("répond 404 pour ces images, sans lecture de fichier ni journal", async () => {
    bd.imageFindFirst.mockResolvedValue({
      id: "img-f",
      slug: SLUG,
      filePath: `images/${SLUG}.webp`,
      module: "interventions",
      licenseType: "CC BY 4.0",
      watermarkEnabled: false,
      translations: [{ slug: SLUG }],
    });
    const res = await GET(
      new Request(`https://axion-ia.com/fr/galerie/${SLUG}/telecharger`) as never,
      { params: Promise.resolve({ locale: "fr" as const, slug: SLUG }) },
    );
    expect(res.status).toBe(404);
    expect(bd.telechargements).not.toHaveBeenCalled();
  });

  it("répond 404 aussi quand seul le slug canonique ou le fichier porte le préfixe", async () => {
    bd.imageFindFirst.mockResolvedValue({
      id: "img-f",
      slug: `${SLUG}`,
      filePath: "images/autre.webp",
      module: "interventions",
      translations: [{ slug: "founder-meeting" }],
    });
    const res = await GET(
      new Request("https://axion-ia.com/en/gallery/founder-meeting/download") as never,
      { params: Promise.resolve({ locale: "en" as const, slug: "founder-meeting" }) },
    );
    expect(res.status).toBe(404);
  });
});
