// @vitest-environment node
/**
 * G2 — décision D1 de Will sur la fiche d'une image de la galerie :
 *   - le créateur JSON-LD est l'Organization « Axion IA SAS » (la Person « Williams Jullin »
 *     seulement si l'image porte son portrait : aucune aujourd'hui) ;
 *   - aucune mention du procédé de création n'est visible (règle de fer de Will) ;
 *   - la FAQ visible et le nœud `FAQPage` portent exactement le même texte.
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
import { cleanImageTitle, IMAGE_TITLE_MAX_LENGTH } from "@/server/image-bank/utils/title";

import ImageDetailPublicPage from "../page";

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_: string, meta: unknown) => meta,
}));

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

function noeudFaq(html: string): Record<string, unknown> {
  const script = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (!script?.[1]) throw new Error("JSON-LD absent");
  const graphe = JSON.parse(script[1]) as { "@graph": Array<Record<string, unknown>> };
  const faq = graphe["@graph"].find((n) => n["@type"] === "FAQPage");
  if (!faq) throw new Error("nœud FAQPage absent");
  return faq;
}

beforeEach(() => {
  bd.findFirst.mockReset().mockResolvedValue(traduction());
  bd.findMany.mockReset().mockResolvedValue([]);
});

describe("G2 — créateur (Organization tant qu'aucun portrait du fondateur)", () => {
  it("l'ImageObject attribue l'image à l'Organization Axion IA SAS", () => {
    const graine = traduction();
    const jsonld = buildImageObjectJsonLd({
      image: graine.image as unknown as ImageArg,
      translation: graine as unknown as TranslationArg,
      locale: "fr",
      cdnUrl: "https://cdn.test",
      pageUrl: "https://axion-ia.com/fr/galerie/tableau-de-bord-ia",
    });

    const createur = jsonld.creator as Record<string, unknown>;
    expect(createur["@type"]).toBe("Organization");
    expect(createur.name).toBe("Axion IA SAS");

    // Le reste du bloc de droits est conservé.
    expect((jsonld.copyrightHolder as Record<string, unknown>)["@type"]).toBe("Organization");
    expect(jsonld.license).toBeTruthy();
  });

  it("reste une Organization, sans nœud isBasedOn", () => {
    const graine = traduction();
    const jsonld = buildImageObjectJsonLd({
      image: graine.image as unknown as ImageArg,
      translation: graine as unknown as TranslationArg,
      locale: "fr",
      cdnUrl: "https://cdn.test",
      pageUrl: "https://axion-ia.com/fr/galerie/tableau-de-bord-ia",
    });

    expect(jsonld.isBasedOn).toBeUndefined();
    expect((jsonld.creator as Record<string, unknown>)["@type"]).toBe("Organization");
  });
});

describe("G2 — mention visible", () => {
  it("affiche l'auteur sans mentionner le procédé de création", async () => {
    const html = await rendreHtml();
    expect(visibleSansJsonLd(html)).toContain("Axion IA SAS");
    expect(visibleSansJsonLd(html)).not.toMatch(/générée? par IA/i);
  });
});

describe("G2 — FAQ visible = FAQ JSON-LD", () => {
  it("les deux réponses structurées sont mot pour mot dans le visible", async () => {
    const html = await rendreHtml();
    const visible = visibleSansJsonLd(html);
    const faq = noeudFaq(html);
    const questions = faq.mainEntity as Array<Record<string, unknown>>;

    expect(questions.length).toBe(2);
    for (const question of questions) {
      expect(visible).toContain(question.name as string);
      const reponse = question.acceptedAnswer as Record<string, unknown>;
      expect(visible).toContain(reponse.text as string);
    }
  });
});

describe("G2 — titre propre", () => {
  it("retire le suffixe technique et les doublons, et tient en ~60 signes", () => {
    expect(cleanImageTitle("Tableau de bord IA | Axion-IA")).toBe("Tableau de bord IA");
    expect(cleanImageTitle("Image IA Image IA générée")).toBe("Image IA générée");

    const long = cleanImageTitle(
      "Un titre de galerie vraiment très long qui dépasse largement la limite de soixante signes",
    );
    expect(long.length).toBeLessThanOrEqual(IMAGE_TITLE_MAX_LENGTH);
    expect(long).not.toMatch(/\s$/);
  });

  it("le h1 rendu est nettoyé", async () => {
    const html = await rendreHtml();
    const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1];
    expect(h1).toBe("Tableau de bord IA pour PME");
  });
});

describe("Texte lu dans l'image", () => {
  it("rend un h2 visible, sans <details>, quand le champ est rempli", async () => {
    bd.findFirst.mockResolvedValue({ ...traduction(), embeddedText: "Comprendre et former" });
    const html = await rendreHtml();
    expect(html).toMatch(/<h2[^>]*>Ce que dit l’image<\/h2>/);
    expect(html).toContain("Comprendre et former");
    // Le bloc n'est pas un <details> replié (la FAQ, elle, en utilise).
    expect(html).not.toMatch(/<details[^>]*>(?:(?!<\/details>)[\s\S])*Comprendre et former/);
  });

  it("est absent quand le texte porte une promesse, données structurées comprises", async () => {
    bd.findFirst.mockResolvedValue({ ...traduction(), embeddedText: "Gain : 42 %" });
    const html = await rendreHtml();
    expect(html).not.toContain("Ce que dit l’image");
    expect(html).not.toContain("Gain : 42 %");
  });

  it("est absent quand le champ est vide", async () => {
    const html = await rendreHtml();
    expect(html).not.toContain("Ce que dit l’image");
  });
});
