// @vitest-environment node
/**
 * Fiche d'une image à droits réservés (hors logo) : aucun CC BY, aucun « réutilisez librement »,
 * FAQ visible et JSON-LD sans « réutilisable ». Une image CC BY garde tout.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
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

import ImageDetailPublicPage from "../page";

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_: string, meta: unknown) => meta,
}));

const SLUG = "williams-jullin-portrait-atelier";

function traduction(licenseType: string) {
  return {
    slug: SLUG,
    languageCode: "fr",
    isPublished: true,
    title: "Portrait en atelier | Axion-IA",
    alt: "Portrait en atelier",
    caption: null,
    description: "x".repeat(120),
    aiSummary: null,
    embeddedText: null,
    metaTitle: null,
    metaDescription: null,
    ogTitle: null,
    ogDescription: null,
    faq: [
      { question: "Quelle licence ?", reponse: "Publiée sous licence CC BY 4.0, réutilisable." },
      { question: "Où ?", reponse: "À l'atelier." },
    ],
    image: {
      id: "img-res",
      slug: SLUG,
      filePath: "/images/portrait.webp",
      avifPath: null,
      thumbnailPath: null,
      fileHash: "abcdef1234567890",
      width: 1280,
      height: 720,
      fileFormat: "webp",
      fileSize: 123456,
      module: "presse",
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
      publishedAt: new Date("2026-01-02T10:00:00Z"),
      updatedAt: new Date("2026-01-03T10:00:00Z"),
      createdAt: new Date("2026-01-01T10:00:00Z"),
    },
  };
}

async function rendre(licenseType: string, sansFaqFiche = false) {
  const tr = traduction(licenseType);
  bd.findFirst.mockResolvedValue(sansFaqFiche ? { ...tr, faq: null } : tr);
  const html = renderToStaticMarkup(
    (await ImageDetailPublicPage({
      params: Promise.resolve({ locale: "fr" as const, slug: SLUG }),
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
});

describe("fiche d'une image à droits réservés", () => {
  it("n'annonce ni CC BY, ni réutilisation libre, ni lien « Licence et citation »", async () => {
    const { visible } = await rendre("all-rights-reserved");
    expect(visible).not.toMatch(/CC BY|librement|creativecommons/i);
    expect(visible).not.toMatch(/est réutilisable|Oui/);
    expect(visible).not.toContain("Licence et citation");
    expect(visible).toContain("Tous droits réservés");
    expect(visible).toContain("Droits et crédit");
  });

  it("la FAQ visible et le JSON-LD refusent la réutilisation, sur « image »", async () => {
    const { visible, jsonld } = await rendre("all-rights-reserved");
    expect(visible).toContain("Puis-je réutiliser cette image ?");
    expect(jsonld).toContain("Puis-je réutiliser cette image ?");
    expect(jsonld).not.toMatch(/CC BY|creativecommons|Oui,/i);
    const faq = (JSON.parse(jsonld)["@graph"] as Array<Record<string, unknown>>).find(
      (n) => n["@type"] === "FAQPage",
    );
    expect(JSON.stringify(faq)).not.toMatch(/logo|réutilisable/i);
  });

  it("une image CC BY garde badge, invitation et lien licence", async () => {
    const { visible } = await rendre("CC BY 4.0");
    expect(visible).toContain("CC BY 4.0");
    expect(visible).toContain("Réutilisez cette image librement");
    expect(visible).toContain("Licence et citation");
  });

  it("la valeur « cc-by-4.0 » de la base n'est jamais affichée en brut : « CC BY 4.0 »", async () => {
    const { visible, jsonld } = await rendre("cc-by-4.0", true);
    expect(visible + jsonld).not.toContain("cc-by-4.0");
    // « Utilisation » et la FAQ (visible et JSON-LD).
    expect(jsonld).toContain("sous licence CC BY 4.0");
    expect(visible).toContain("sous licence CC BY 4.0");
    // La ligne « Licence » des détails.
    expect(visible).toMatch(
      /<a href="https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/"[^>]*>CC BY 4\.0<\/a>/,
    );
  });
});
