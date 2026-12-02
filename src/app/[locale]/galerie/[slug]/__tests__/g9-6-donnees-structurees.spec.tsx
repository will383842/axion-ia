// @vitest-environment node
/**
 * G9-6 — données structurées exactes : nœud sujet minimal, fil d'Ariane JSON-LD
 * identique au fil visible, signature = créateur, copyrightNotice en français.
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

const PARAMS = Promise.resolve({ locale: "fr" as const, slug: "audit-ia-pme" });

function traduction() {
  return {
    slug: "audit-ia-pme",
    languageCode: "fr",
    isPublished: true,
    title: "Audit IA pour PME | Axion-IA",
    alt: "Audit IA pour une PME",
    caption: null,
    description: "x".repeat(120),
    aiSummary: null,
    embeddedText: null,
    metaTitle: null,
    metaDescription: null,
    ogTitle: null,
    ogDescription: null,
    image: {
      id: "img-g96",
      filePath: "/images/audit-ia-pme.webp",
      avifPath: null,
      thumbnailPath: null,
      fileHash: "abcdef1234567890",
      width: 1280,
      height: 720,
      fileFormat: "webp",
      fileSize: 123456,
      module: "audits",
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
      subjectOfType: "Course",
      subjectOfUrl: "https://axion-ia.com/fr/audit",
      category: null,
      tags: [],
      publishedAt: new Date("2026-01-02T10:00:00Z"),
      updatedAt: new Date("2026-01-03T10:00:00Z"),
      createdAt: new Date("2026-01-01T10:00:00Z"),
    },
  };
}

async function rendre(): Promise<string> {
  const page = await ImageDetailPublicPage({ params: PARAMS });
  return renderToStaticMarkup(page as ReactNode);
}

function graphe(html: string): Array<Record<string, unknown>> {
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (!m?.[1]) throw new Error("JSON-LD absent");
  return (JSON.parse(m[1]) as { "@graph": Array<Record<string, unknown>> })["@graph"];
}

beforeEach(() => {
  bd.findFirst.mockReset().mockResolvedValue(traduction());
  bd.findMany.mockReset().mockResolvedValue([]);
});

describe("G9-6 — nœud sujet", () => {
  it("ne porte que @id, @type et url (pas de Course/Event inventé)", async () => {
    const sujet = graphe(await rendre()).find(
      (n) => n["@id"] === "https://axion-ia.com/fr/audit#service",
    );
    expect(sujet).toEqual({
      "@id": "https://axion-ia.com/fr/audit#service",
      "@type": "Service",
      url: "https://axion-ia.com/fr/audit",
    });
    expect(
      graphe(await rendre()).some((n) => n["@type"] === "Course" || n["@type"] === "Event"),
    ).toBe(false);
  });
});

describe("G9-6 — fil d'Ariane", () => {
  it("le JSON-LD a 4 niveaux identiques aux libellés visibles, titre nettoyé", async () => {
    const html = await rendre();
    const fil = graphe(html).find((n) => n["@type"] === "BreadcrumbList");
    const noms = (fil?.itemListElement as Array<{ name: string }>).map((i) => i.name);
    expect(noms).toEqual(["Accueil", "Banque d'images", "Audits IA", "Audit IA pour PME"]);
    const visible = html
      .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "")
      .replace(/&#x27;/g, "'");
    for (const nom of noms) expect(visible).toContain(nom);
    expect(visible).not.toContain("Audit IA pour PME | Axion-IA</li>");
  });
});

describe("G9-6 — signature et mention de droits", () => {
  it("signe « Par Williams Jullin » avec un lien vers sa page équipe", async () => {
    const html = await rendre();
    expect(html).toContain('href="/fr/equipe/williams"');
    expect(html).toContain("Par Williams Jullin");
    expect(html).not.toContain("Par Axion-IA");
  });

  it("copyrightNotice en français, licence et créateur conservés", async () => {
    const image = graphe(await rendre()).find((n) => n["@type"] === "ImageObject");
    expect(image?.copyrightNotice).toBe("© Axion IA SAS — Licence CC BY 4.0");
    expect((image?.creator as Record<string, unknown>)["@type"]).toBe("Person");
    expect(image?.acquireLicensePage).toBe("https://axion-ia.com/fr/galerie/audit-ia-pme");
    expect(image?.license).toBeTruthy();
  });
});
