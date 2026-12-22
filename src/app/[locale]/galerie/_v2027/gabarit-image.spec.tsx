/**
 * Gabarit unique des pages d'image (2027) : cadre identique, paragraphes, ordre du HTML, page au ton neutre quand
 * l'image montre le fondateur. Le rendu passe par la VRAIE page (`page.tsx`), base simulée.
 */
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ findFirst: vi.fn(), findMany: vi.fn(), preload: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAssetTranslation: { findFirst: bd.findFirst },
    imageAsset: { findMany: bd.findMany },
  },
}));
vi.mock("react-dom", async (original) => {
  const vrai = await original<typeof import("react-dom")>();
  return { ...vrai, default: { ...vrai, preload: bd.preload }, preload: bd.preload };
});

import ImageDetailPublicPage from "../[slug]/page";
import { montreLeFondateur } from "@/server/image-bank/droits-reserves";

const DESCRIPTION =
  "Le dirigeant est assis à une table. Devant lui, une tasse blanche, une tablette et un ordinateur portable. " +
  "Derrière, des cloisons vitrées laissent voir un couloir et deux personnes qui passent avec des dossiers. " +
  "La lumière vient de la gauche. Un carnet ouvert porte des notes manuscrites prises pendant la réunion du matin.";

function fiche(sur: Record<string, unknown> = {}, image: Record<string, unknown> = {}) {
  const slug = (sur.slug as string | undefined) ?? "axion-ia-atelier";
  return {
    slug,
    languageCode: "fr",
    isPublished: true,
    title: "Un atelier en réunion",
    alt: "Alt de l'image",
    caption: "Mise en situation : une réunion.",
    description: DESCRIPTION,
    aiSummary: "Résumé qui vante une offre.",
    embeddedText: null,
    metaTitle: null,
    metaDescription: null,
    ogTitle: null,
    ogDescription: null,
    faq: null,
    liens: null,
    ...sur,
    image: {
      id: "i1",
      slug,
      filePath: "images/a.webp",
      avifPath: "images/a.avif",
      thumbnailPath: null,
      fileHash: "abcdef1234567890",
      width: 1200,
      height: 630,
      fileFormat: "webp",
      fileSize: 1,
      module: "audits",
      copyrightHolder: "Axion-IA",
      licenseType: "cc-by-4.0",
      licenseUrl: null,
      keywordsPrimary: null,
      keywordsSecondary: ["réunion", "atelier"],
      tags: [],
      publishedAt: new Date("2026-12-01T10:00:00Z"),
      updatedAt: new Date("2026-12-01T10:00:00Z"),
      createdAt: new Date("2026-12-01T10:00:00Z"),
      ...image,
    },
  };
}

async function rendre(sur = {}, image = {}) {
  bd.findFirst.mockResolvedValue(fiche(sur, image));
  const page = await ImageDetailPublicPage({
    params: Promise.resolve({ locale: "fr" as const, slug: "axion-ia-atelier" }),
  });
  const html = renderToStaticMarkup(page as ReactNode);
  return {
    html,
    visible: html.replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/&#x27;/g, "'"),
    jsonld: [
      ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
    ].flatMap((m) => {
      const j = JSON.parse(m[1]!) as Record<string, unknown>;
      return (j["@graph"] as Record<string, unknown>[] | undefined) ?? [j];
    }),
  };
}

beforeEach(() => {
  bd.findMany.mockReset().mockResolvedValue([]);
  bd.preload.mockReset();
});

describe("cadre identique, place réservée, LCP", () => {
  it.each([
    ["bannière", 1200, 630],
    ["carré", 1080, 1080],
    ["portrait", 1000, 1500],
    ["petit logo", 300, 80],
  ])("%s : même cadre, dimensions réelles, image prioritaire", async (_n, width, height) => {
    const { visible } = await rendre({}, { width, height });
    expect(visible).toContain(`<span class="gf-cadre" style="--l:${width};--h:${height}">`);
    const img = /<figure class="gf-fig">[\s\S]*?(<img[^>]*>)/.exec(visible)?.[1] ?? "";
    expect(img).toContain(`width="${width}" height="${height}"`);
    expect(img).toContain('fetchPriority="high"');
    expect(img).not.toContain('loading="lazy"');
  });
  it("préchargement : mêmes variantes et mêmes tailles que l'image, en AVIF", async () => {
    const { visible } = await rendre({}, { width: 1000, height: 1500 });
    const source = /<source type="image\/avif" srcSet="([^"]*)" sizes="([^"]*)"/.exec(visible);
    expect(source?.[2]).toMatch(/, 58vw$/);
    expect(bd.preload).toHaveBeenCalledWith(
      expect.stringContaining("a.avif"),
      expect.objectContaining({
        type: "image/avif",
        fetchPriority: "high",
        imageSizes: source?.[2],
        imageSrcSet: source?.[1]?.replace(/&amp;/g, "&"),
      }),
    );
  });
});

describe("structure de la page", () => {
  it("un h1 ; fil, titre, image, légende, réponse, texte, licence, questions dans cet ordre", async () => {
    const { visible } = await rendre();
    expect(visible.match(/<h1/g)).toHaveLength(1);
    const reperes = [
      "<nav",
      "<h1",
      "<figure",
      "<figcaption",
      "data-en-bref",
      'id="description"',
      'id="licence"',
      'id="faq"',
      'id="loin"',
    ];
    const places = reperes.map((r) => visible.indexOf(r));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });
  it("description en plusieurs paragraphes, jamais un bloc", async () => {
    const { visible } = await rendre();
    const bloc = /id="description"([\s\S]*?)<aside/.exec(visible)?.[1] ?? "";
    expect(bloc.match(/<p>/g)?.length).toBeGreaterThan(1);
    expect(bloc).not.toContain(DESCRIPTION);
  });
  it("sans résumé : la description ouvre la page et n'est pas répétée plus bas", async () => {
    const { visible } = await rendre({ aiSummary: null });
    expect(visible).toMatch(/data-en-bref="true">Le dirigeant est assis à une table\./);
    expect(visible.split("Le dirigeant est assis à une table.")).toHaveLength(2);
  });
});

describe("l'image montre le fondateur : ton de portrait de presse", () => {
  const SLUGS = ["axion-ia-williams-jullin-reunion", "williams-jullin-portrait"];

  it("reconnaît ses photos et ses mises en situation, rien d'autre", () => {
    for (const slug of SLUGS) expect(montreLeFondateur({ slug })).toBe(true);
    expect(montreLeFondateur({ slug: "axion-ia-atelier" })).toBe(false);
    expect(montreLeFondateur({ slug: null })).toBe(false);
  });

  it.each(SLUGS)(
    "%s : ni offre, ni appel, ni résumé commercial ; un seul lien, discret",
    async (slug) => {
      const reserve = slug.startsWith("williams") ? { licenseType: "all-rights-reserved" } : {};
      const { visible, jsonld } = await rendre({ slug }, reserve);
      expect(visible).not.toContain("Réserver un appel");
      expect(visible).not.toContain("Résumé qui vante une offre.");
      expect(visible).not.toContain('id="loin"');
      expect(visible).not.toMatch(/href="\/fr\/(?:audit|contact|journee-ia|appel)/);
      expect(visible.match(/href="\/fr\/equipe\/williams"/g)).toHaveLength(1);
      expect(visible).not.toContain("gf-btn--plein");
      const image = jsonld.find((n) => n["@type"] === "ImageObject");
      expect(image).toBeDefined();
      expect(image).not.toHaveProperty("abstract");
    },
  );

  it("témoin : une autre image garde le résumé, le service lié et l'appel", async () => {
    const { visible, jsonld } = await rendre();
    expect(visible).toContain("Résumé qui vante une offre.");
    expect(visible).toContain("Réserver un appel");
    expect(visible).toContain('href="/fr/audit"');
    expect(visible).not.toContain("/fr/equipe/williams");
    expect(jsonld.find((n) => n["@type"] === "ImageObject")).toHaveProperty(
      "abstract",
      "Résumé qui vante une offre.",
    );
  });
});

describe("données structurées = visible", () => {
  it("la licence porte son nom, jamais le code de la base", async () => {
    const { visible } = await rendre();
    expect(visible).toContain("CC BY 4.0, avec crédit");
    expect(visible).not.toContain("cc-by-4.0");
  });
  it("un seul nœud de chaque type, et la FAQ structurée est affichée mot pour mot", async () => {
    const { visible, jsonld } = await rendre();
    for (const type of ["ImageObject", "BreadcrumbList", "FAQPage", "WebPage"]) {
      expect(
        jsonld.filter((n) => n["@type"] === type),
        type,
      ).toHaveLength(1);
    }
    const faq = jsonld.find((n) => n["@type"] === "FAQPage") as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    expect(faq.mainEntity.length).toBeGreaterThan(0);
    for (const q of faq.mainEntity) {
      expect(visible).toContain(q.name);
      expect(visible).toContain(q.acceptedAnswer.text);
    }
  });
});

describe("images voisines", () => {
  it("cadre carré commun, un seul lien par image, chargement différé", async () => {
    bd.findMany.mockResolvedValue([
      {
        ...fiche({ slug: "v1" }).image,
        id: "v1",
        slug: "v1",
        translations: [fiche({ slug: "v1", title: "Voisine un" })],
      },
      {
        ...fiche({ slug: "v2" }, { width: 900, height: 1600 }).image,
        id: "v2",
        slug: "v2",
        translations: [fiche({ slug: "v2", title: "Voisine deux" })],
      },
    ]);
    const { visible } = await rendre();
    const bloc = /class="gf-voisines">([\s\S]*?)<\/ul>/.exec(visible)?.[1] ?? "";
    expect(bloc.match(/class="gf-cadre gf-cadre--vignette"/g)).toHaveLength(2);
    expect(bloc.match(/<a /g)).toHaveLength(2);
    expect(bloc.match(/loading="lazy"/g)).toHaveLength(2);
    expect(bloc).toContain("--l:900;--h:1600");
  });
});
