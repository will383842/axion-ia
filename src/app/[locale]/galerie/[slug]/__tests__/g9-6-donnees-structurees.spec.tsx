// @vitest-environment node
/**
 * G9-6 — données structurées exactes : nœud sujet minimal, fil d'Ariane JSON-LD
 * identique au fil visible, signature = créateur, copyrightNotice en français.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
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

let surcharge: Record<string, unknown> = {};

async function rendre(): Promise<string> {
  const base = traduction();
  bd.findFirst.mockResolvedValue({ ...base, image: { ...base.image, ...surcharge } });
  const page = await ImageDetailPublicPage({ params: PARAMS });
  return renderToStaticMarkup(page as ReactNode);
}

function graphe(html: string): Array<Record<string, unknown>> {
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (!m?.[1]) throw new Error("JSON-LD absent");
  return (JSON.parse(m[1]) as { "@graph": Array<Record<string, unknown>> })["@graph"];
}

beforeEach(() => {
  surcharge = {};
  bd.findFirst.mockReset().mockResolvedValue(traduction());
  bd.findMany.mockReset().mockResolvedValue([]);
});

describe("G9-6 — nœud sujet", () => {
  it("ne porte que @id, @type et url (pas de Course/Event inventé)", async () => {
    const sujet = graphe(await rendre()).find(
      (n) => n["@id"] === "https://axion-ia.com/fr/galerie/audit-ia-pme#subject",
    );
    expect(sujet).toEqual({
      "@id": "https://axion-ia.com/fr/galerie/audit-ia-pme#subject",
      "@type": "Service",
      url: "https://axion-ia.com/fr/audit",
    });
    expect(
      graphe(await rendre()).some((n) => n["@type"] === "Course" || n["@type"] === "Event"),
    ).toBe(false);
  });

  it("ne référence pas <subjectOfUrl>#service et reste lié à l'image (about)", async () => {
    const g = graphe(await rendre());
    expect(g.some((n) => n["@id"] === "https://axion-ia.com/fr/audit#service")).toBe(false);
    const image = g.find((n) => n["@type"] === "ImageObject");
    expect(image?.about).toEqual({ "@id": "https://axion-ia.com/fr/galerie/audit-ia-pme#subject" });
    const page = g.find((n) => n["@type"] === "WebPage");
    expect(page?.primaryImageOfPage).toEqual({ "@id": image?.["@id"] });
    expect(page?.name).toBe("Audit IA pour PME");
    expect(image?.name).toBe("Audit IA pour PME");
  });
});

describe("G9-11 — réponse directe", () => {
  it("affiche le résumé une seule fois, juste sous le H1", async () => {
    bd.findFirst.mockResolvedValue({ ...traduction(), aiSummary: "La réponse en une phrase." });
    const html = renderToStaticMarkup(
      (await ImageDetailPublicPage({ params: PARAMS })) as ReactNode,
    );
    expect(html).toMatch(/<\/h1><p class="image-about[^"]*">La réponse en une phrase\.<\/p>/);
    expect(html.match(/class="image-about/g)).toHaveLength(1);
    expect(html).not.toContain("À propos de cette image");
  });
});

describe("G9-6 — cas limites", () => {
  it("subjectOfType Article : nœud sujet de type Article", async () => {
    surcharge = { subjectOfType: "Article", subjectOfUrl: "https://axion-ia.com/fr/blog/x" };
    const sujet = graphe(await rendre()).find(
      (n) => n["@id"] === "https://axion-ia.com/fr/galerie/audit-ia-pme#subject",
    );
    expect(sujet).toEqual({
      "@id": "https://axion-ia.com/fr/galerie/audit-ia-pme#subject",
      "@type": "Article",
      url: "https://axion-ia.com/fr/blog/x",
    });
  });

  it("module absent : fil d'Ariane à 3 niveaux, jamais ?module=null", async () => {
    surcharge = { module: null };
    const html = await rendre();
    const fil = graphe(html).find((n) => n["@type"] === "BreadcrumbList");
    const noms = (fil?.itemListElement as Array<{ name: string }>).map((i) => i.name);
    expect(noms).toEqual(["Accueil", "Banque d'images", "Audit IA pour PME"]);
    expect(html).not.toContain("module=null");
  });
});

describe("G9-6 — fil d'Ariane", () => {
  it("le JSON-LD a 4 niveaux identiques aux libellés visibles, titre nettoyé", async () => {
    const html = await rendre();
    const fil = graphe(html).find((n) => n["@type"] === "BreadcrumbList");
    const noms = (fil?.itemListElement as Array<{ name: string }>).map((i) => i.name);
    expect(noms).toEqual(["Accueil", "Banque d'images", "Audit IA", "Audit IA pour PME"]);
    const visible = html
      .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "")
      .replace(/&#x27;/g, "'");
    for (const nom of noms) expect(visible).toContain(nom);
    const items = fil?.itemListElement as Array<{ item: string }>;
    expect(items[2]?.item).toBe("https://axion-ia.com/fr/galerie?module=audits");
    expect(visible).toContain('href="/fr/galerie?module=audits"');
    expect(visible).not.toContain("Audit IA pour PME | Axion-IA</li>");
  });
});

describe("G9-6 — signature et mention de droits", () => {
  it("signe « Par Axion IA SAS » sans lien vers la page fondateur", async () => {
    const html = await rendre();
    expect(html).toContain("Par Axion IA SAS");
    expect(html).not.toContain("Par Williams Jullin");
    expect(html).not.toContain('href="/fr/equipe/williams"');
  });

  it("copyrightNotice en français avec année, créateur Organization", async () => {
    const image = graphe(await rendre()).find((n) => n["@type"] === "ImageObject");
    expect(image?.copyrightNotice).toBe("© 2026 Axion IA SAS — Licence CC BY 4.0");
    expect(image?.creditText).toBe("Axion-IA.com");
    expect((image?.copyrightHolder as Record<string, unknown>).name).toBe("Axion IA SAS");
    const creator = image?.creator as Record<string, unknown>;
    expect(creator).toEqual({ "@id": "https://axion-ia.com/#organization" });
    const org = graphe(await rendre()).find((n) => n["@type"] === "Organization");
    expect(org).toBeDefined();
    expect(org?.["@type"]).toBe("Organization");
    expect(creator["@id"]).toBe(org?.["@id"]);
    expect(creator["@id"]).toBe("https://axion-ia.com/#organization");
    expect(creator.name).toBeUndefined();
    expect(org?.name).toBe("Axion-IA.com");
    expect(graphe(await rendre()).find((n) => n["@type"] === "WebSite")?.name).toBe("Axion-IA.com");
    expect(image?.acquireLicensePage).toBe("https://axion-ia.com/fr/galerie/audit-ia-pme");
    expect(image?.license).toBeTruthy();
  });

  it("titulaire tiers : gardé partout, jamais « Axion IA SAS »", async () => {
    surcharge = { copyrightHolder: "Jeanne Photo" };
    const html = await rendre();
    const image = graphe(html).find((n) => n["@type"] === "ImageObject");
    expect(image?.copyrightNotice).toBe("© 2026 Jeanne Photo — Licence CC BY 4.0");
    expect(image?.creditText).toBe("Jeanne Photo");
    expect((image?.copyrightHolder as Record<string, unknown>).name).toBe("Jeanne Photo");
    expect(html).toContain("© 2026 Jeanne Photo");
  });
});

describe("JSON-LD : pas de sortie de balise", () => {
  it("écrit `<` en \\u003c et reste du JSON lisible", async () => {
    bd.findFirst.mockResolvedValue({
      ...traduction(),
      title: "Audit </script><script>alert(1)</script>",
      description: `</script><b>${"x".repeat(120)}`,
    });
    const html = renderToStaticMarkup(
      (await ImageDetailPublicPage({ params: PARAMS })) as ReactNode,
    );
    const brut = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
    expect(brut).not.toContain("<");
    expect(brut).toContain("\\u003c");
    expect(() => JSON.parse(brut)).not.toThrow();
  });

  it("le hub échappe aussi son JSON-LD", () => {
    const src = readFileSync(join(process.cwd(), "src/app/[locale]/galerie/page.tsx"), "utf-8");
    expect(src).toContain('JSON.stringify(pageGraph).replace(/</g, "\\\\u003c")');
  });
});

describe("G9-6 — en-tête du service", () => {
  it("ne mentionne plus Course | Event", () => {
    const src = readFileSync(
      join(process.cwd(), "src/server/image-bank/services/image-jsonld-graph.service.ts"),
      "utf-8",
    );
    expect(src.split("*/")[0]).not.toMatch(/Course \| Event/);
  });
});
