// @vitest-environment node
// Fiche G2 — page détail `/galerie/[slug]` : créateur Person, mention IA
// visible sous l'image, FAQ visible identique au JSON-LD FAQPage, titre propre.
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER, founderUrl } from "@/lib/brand";

const h = vi.hoisted(() => ({ row: null as unknown }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAssetTranslation: {
      findFirst: async () => h.row,
    },
  },
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
}));
vi.mock("next/image", () => ({
  getImageProps: ({ src, sizes }: { src: string; sizes?: string }) => ({
    props: { src, srcSet: `${src} 1x`, sizes },
  }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: ReactNode }) => (
    <a href={String(href)}>{children}</a>
  ),
}));
vi.mock("react-dom", () => ({ default: { preload: vi.fn() } }));
vi.mock("@/components/galerie/GalleryGrid", () => ({ GalleryGrid: () => null }));
vi.mock("@/server/image-bank/services/image-bank.service", () => ({
  imageBankService: { findRelatedImages: async () => [] },
}));

import Page, { generateMetadata } from "../page";
import type { ImageAsset, ImageAssetTranslation } from "../../../../../../prisma/generated/client";

const SLUG = "axion-ia-audit-ia-analyse-donnees-historiques";

function imageAsset(): ImageAsset {
  return {
    id: "img-1",
    slug: SLUG,
    filePath: "/images/audit-ia-analyse-donnees.webp",
    width: 1280,
    height: 720,
    fileFormat: "webp",
    fileSize: 120_000,
    copyrightHolder: "Axion-IA",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    licenseType: "cc-by-4.0",
    thumbnailPath: null,
    avifPath: null,
    publishedAt: new Date("2026-11-01T10:00:00Z"),
    updatedAt: new Date("2026-11-02T10:00:00Z"),
    createdAt: new Date("2026-11-01T09:00:00Z"),
    photographerName: null,
    photographerUrl: null,
    geoPlacename: null,
    geoPosition: null,
    keywordsPrimary: "audit IA",
    keywordsSecondary: ["PME", "données"],
    targetCountries: ["FR"],
    geoRegion: null,
    sourceType: "ai_generated",
    aiModel: "Ideogram",
    module: "audits",
    subjectOfType: "Service",
    subjectOfUrl: "https://axion-ia.com/fr/audit",
    targetCity: null,
    tags: [],
    category: null,
    translations: [
      { languageCode: "fr", slug: SLUG },
      { languageCode: "en", slug: "axion-ia-ai-audit-data-analysis" },
    ],
  } as unknown as ImageAsset;
}

function translation(): ImageAssetTranslation {
  return {
    id: "tr-1",
    imageId: "img-1",
    languageCode: "fr",
    slug: SLUG,
    // Titre seedé : « Axion-IA — … » — la marque doit disparaître du <h1>/<title>.
    title: "Axion-IA — Audit IA Analyse Donnees Historiques Performance Entreprise",
    alt: "Audit IA — analyse des données historiques d'une entreprise",
    caption: "Audit IA — analyse des données historiques",
    description:
      "Cette image illustre la phase d'analyse des données historiques d'un audit IA : consolidation des sources, détection des tendances et priorisation des cas d'usage.",
    aiSummary:
      "Un consultant Axion-IA analyse les données historiques d'une entreprise pour identifier les tâches automatisables et chiffrer le gain avant tout déploiement.",
    embeddedText: null,
    metaTitle: null,
    metaDescription: null,
    isPublished: true,
    publishedAt: new Date("2026-11-01T10:00:00Z"),
  } as unknown as ImageAssetTranslation;
}

function ligne() {
  return { ...translation(), image: imageAsset() };
}

type Graph = { "@graph": Array<Record<string, unknown>> };

function graphFrom(html: string): Graph {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (!match) throw new Error("JSON-LD absent du HTML");
  return JSON.parse(match[1] ?? "{}") as Graph;
}

function sansLdJson(html: string): string {
  return html
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

async function htmlPage(): Promise<string> {
  const params = Promise.resolve({ locale: "fr" as const, slug: SLUG });
  return renderToStaticMarkup((await Page({ params })) as ReactNode);
}

beforeEach(() => {
  h.row = ligne();
});

describe("page /galerie/[slug] — fiche G2", () => {
  it("le JSON-LD ImageObject attribue la création à Williams Jullin (Person) et conserve les droits", async () => {
    const graph = graphFrom(await htmlPage());
    const imageObject = graph["@graph"].find((node) => node["@type"] === "ImageObject");

    expect(imageObject).toBeDefined();
    expect(imageObject?.creator).toMatchObject({
      "@type": "Person",
      name: FOUNDER.fullName,
      url: founderUrl(),
    });
    expect(imageObject?.copyrightHolder).toMatchObject({
      "@type": "Organization",
      name: "Axion-IA",
    });
    expect(imageObject?.license).toBe("https://creativecommons.org/licenses/by/4.0/");
    // Image générée par IA : la production reste l'organisation, jamais la Person.
    expect(imageObject?.productionCompany).toMatchObject({
      "@type": "Organization",
      name: "Axion-IA",
    });
  });

  it("affiche sous l'image la mention « Image générée par IA · Créée par Williams Jullin »", async () => {
    const html = sansLdJson(await htmlPage());
    expect(html).toContain("Image générée par IA · Créée par Williams Jullin");
  });

  it("la FAQ visible porte exactement le texte du nœud FAQPage", async () => {
    const html = await htmlPage();
    const faqNode = graphFrom(html)["@graph"].find((node) => node["@type"] === "FAQPage");
    expect(faqNode).toBeDefined();

    const questions = faqNode?.mainEntity as Array<{
      "@type": string;
      name: string;
      acceptedAnswer: { "@type": string; text: string };
    }>;
    expect(questions).toHaveLength(3);

    const visible = sansLdJson(html);
    for (const question of questions) {
      expect(visible).toContain(question.name);
      expect(visible).toContain(question.acceptedAnswer.text);
    }
    // La FAQ est bien rendue en HTML, pas seulement dans le script JSON-LD :
    // trois questions visibles (les <dt> de la sidebar ont une autre classe).
    expect((visible.match(/<dt class="text-sm font-semibold text-gray-900">/g) ?? []).length).toBe(
      3,
    );
  });

  it("rend un <title> et un <h1> propres, sans marque dupliquée ni suffixe technique", async () => {
    const meta = await generateMetadata({
      params: Promise.resolve({ locale: "fr" as const, slug: SLUG }),
    });
    const expected = "Audit IA Analyse Donnees Historiques Performance Entreprise";

    expect(meta.title).toEqual({ absolute: expected });
    expect(meta.creator).toBe(FOUNDER.fullName);
    expect(expected.length).toBeLessThanOrEqual(60);
    expect(expected).not.toContain("Axion-IA");
    expect(expected).not.toContain("|");

    const html = sansLdJson(await htmlPage());
    expect(html).toContain(
      `<h1 class="text-2xl leading-snug font-bold text-gray-900 lg:text-3xl">${expected}</h1>`,
    );
  });
});
