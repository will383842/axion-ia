// @vitest-environment node
/**
 * Images du fondateur : tous droits réservés, même quand la ligne en base dit encore CC BY 4.0. Ni la
 * page, ni la FAQ, ni le JSON-LD n'annoncent de licence libre, et aucun téléchargement n'est proposé.
 * Une image réellement libre garde sa licence et ses fichiers.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ findFirst: vi.fn(), findMany: vi.fn() }));
const refonte = vi.hoisted(() => ({ nouvelle: false }));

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
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => refonte.nouvelle,
  avecApercu: (_: string, meta: unknown) => meta,
}));

import { SLUGS_PHOTOS_FONDATEUR } from "@/content/galerie/photos-fondateur";
import ImageDetailPublicPage from "../page";
import { urlContactLicenceImages, urlLicenceDesImages } from "@/lib/licence-images";

const LICENCE_LIBRE =
  /CC[\s-]?BY|creative\s*commons|réutilisez[^.<]{0,30}librement|libre de droits/i;

function traduction(slug: string) {
  const date = new Date("2026-01-02T10:00:00Z");
  return {
    slug,
    languageCode: "fr",
    isPublished: true,
    title: "Audit IA pour PME",
    alt: "Audit IA pour une PME",
    caption: null,
    description: "x".repeat(120),
    aiSummary: null,
    embeddedText: null,
    metaTitle: null,
    metaDescription: null,
    ogTitle: null,
    ogDescription: null,
    // Une FAQ restée en base, qui annonce une licence libre : elle ne doit jamais ressortir.
    faq: [
      { question: "Quelle licence ?", reponse: "Licence CC BY 4.0, réutilisez-la librement." },
      { question: "Que montre-t-elle ?", reponse: "Une réunion de travail." },
    ],
    image: {
      id: "img-fondateur",
      slug,
      filePath: "/images/audit-ia-pme.webp",
      avifPath: null,
      thumbnailPath: null,
      fileHash: "abcdef1234567890",
      width: 1280,
      height: 720,
      fileFormat: "webp",
      fileSize: 123456,
      module: "audits",
      copyrightHolder: "Axion-IA",
      licenseType: "cc-by-4.0",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      photographerName: null,
      geoPlacename: null,
      targetCity: null,
      keywordsPrimary: null,
      keywordsSecondary: null,
      category: null,
      tags: [],
      publishedAt: date,
      updatedAt: date,
      createdAt: date,
    },
  };
}

async function rendre(slug: string): Promise<string> {
  bd.findFirst.mockResolvedValue(traduction(slug));
  const params = Promise.resolve({ locale: "fr" as const, slug });
  return renderToStaticMarkup((await ImageDetailPublicPage({ params })) as ReactNode);
}

beforeEach(() => {
  bd.findFirst.mockReset();
  bd.findMany.mockReset().mockResolvedValue([]);
});

describe.each([
  ["fiche actuelle", false],
  ["fiche 2027", true],
])("images du fondateur, %s", (_n, nouvelle) => {
  it.each(SLUGS_PHOTOS_FONDATEUR)("%s : aucune licence libre, aucun téléchargement", async (s) => {
    refonte.nouvelle = nouvelle;
    const html = await rendre(s);
    expect(html).not.toMatch(LICENCE_LIBRE);
    expect(html).not.toContain("/telecharger");
    expect(html).toContain(`"license":"${urlLicenceDesImages()}"`);
    expect(html).toContain(`"acquireLicensePage":"${urlContactLicenceImages()}"`);
    expect(html).toContain("Tous droits réservés");
  });

  it("une image réellement libre garde sa licence et ses fichiers", async () => {
    refonte.nouvelle = nouvelle;
    const html = await rendre("audit-ia-pme");
    expect(html).toMatch(/CC BY 4\.0/);
    expect(html).toContain("creativecommons.org/licenses/by/4.0");
    expect(html).toContain("/telecharger");
    expect(html).toContain("acquireLicensePage");
  });
});
