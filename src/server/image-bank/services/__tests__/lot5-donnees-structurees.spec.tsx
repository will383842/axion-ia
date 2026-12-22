/**
 * Audit galerie, lot 5 : données structurées lues par Google, Bing et les IA.
 * Chaque test rougit sans le correctif correspondant.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/i18n/en-to-fr-redirect", () => ({ isEnLocaleDisabled: () => true }));

import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { buildImageDetailGraph, buildGalleryHubGraph } from "../image-jsonld-graph.service";
import { ImageSeoService } from "../image-seo.service";

type Noeud = Record<string, unknown>;
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";

const IMAGE = {
  id: "i1",
  slug: "audit-ia",
  filePath: "images/audit-ia.webp",
  thumbnailPath: null,
  fileHash: "h1",
  width: 1200,
  height: 675,
  fileFormat: "webp",
  fileSize: 1000,
  copyrightHolder: null,
  licenseType: null,
  licenseUrl: null,
  module: "audits",
  publishedAt: new Date("2026-01-02T10:00:00Z"),
  updatedAt: new Date("2026-01-03T10:00:00Z"),
  createdAt: new Date("2026-01-01T10:00:00Z"),
  subjectOfUrl: null,
  subjectOfType: null,
} as never;
const TR = {
  slug: "audit-ia",
  languageCode: "fr",
  title: "Audit IA",
  alt: "Audit",
  caption: "Une légende",
  description: "Une description",
  metaTitle: null,
  metaDescription: null,
  embeddedText: null,
  aiSummary: null,
} as never;

const detail = () =>
  buildImageDetailGraph({
    image: IMAGE,
    translation: TR,
    locale: "fr",
    cdnUrl: SITE,
    pageUrl: `${SITE}/fr/galerie/audit-ia`,
    breadcrumb: [{ name: "Accueil", url: SITE }],
  })["@graph"] as Noeud[];
const parType = (g: Noeud[], t: string) => g.find((n) => n["@type"] === t) as Noeud;

describe("speakable", () => {
  it("porté par la WebPage, avec les éléments de la fiche 2027", () => {
    const sp = parType(detail(), "WebPage").speakable as { cssSelector: string[] };
    expect(sp.cssSelector).toEqual(["h1", "[data-en-bref]", "figcaption"]);
  });
  it("absent de l'ImageObject (propriété inconnue de schema.org pour ce type)", () => {
    expect(parType(detail(), "ImageObject")).not.toHaveProperty("speakable");
    const seul = new ImageSeoService({
      siteUrl: SITE,
      siteName: "Axion-IA.com",
      organizationId: `${SITE}/#organization`,
    }).generateImageObjectJsonLd(IMAGE, TR, "fr");
    expect(seul).not.toHaveProperty("speakable");
  });
});

describe("WebSite.inLanguage", () => {
  it("sans en-US tant que l'anglais est coupé", () => {
    expect(parType(detail(), "WebSite").inLanguage).toEqual(["fr-FR"]);
  });
});

describe("ImageObject de la liste", () => {
  const hub = (extra: Noeud = {}) =>
    buildGalleryHubGraph({
      locale: "fr",
      pageUrl: `${SITE}/fr/galerie`,
      hubModule: null,
      totalImages: 2,
      breadcrumb: [{ name: "Accueil", url: SITE }],
      images: [
        {
          id: "a",
          slug: "avec-vignette",
          filePath: "images/a.webp",
          width: 1200,
          height: 675,
          title: "Atelier IA",
          thumbnailPath: "images/a-thumb.webp",
          ...extra,
        },
        { id: "b", slug: "sans-vignette", filePath: "images/b.webp", width: 10, height: 10 },
      ] as never,
    })["@graph"] as Noeud[];
  const images = (g: Noeud[]) =>
    (g.find((n) => n["@type"] === "ItemList")!.itemListElement as Array<{ item: Noeud }>).map(
      (e) => e.item,
    );

  it("porte name et thumbnailUrl quand ils existent", () => {
    const [a] = images(hub());
    expect(a!.name).toBe("Atelier IA");
    expect(String(a!.thumbnailUrl)).toContain("/images/a-thumb.webp");
  });
  it("les omet (jamais vides) quand ils manquent", () => {
    const b = images(hub())[1]!;
    expect(b).not.toHaveProperty("name");
    expect(b).not.toHaveProperty("thumbnailUrl");
  });
});

describe("FAQPage de la fiche : auteur = celui que la page signe", () => {
  it("Organization pour une illustration, fondateur seulement avec son portrait", async () => {
    const { Faq } = await import("@/components/pages-2027/socle/Faq");
    const auteurDe = (id?: string) => {
      const html = renderToStaticMarkup(
        <Faq id="f" questions={[{ q: "Q ?", r: "R." }]} {...(id ? { auteurId: id } : {})} />,
      );
      const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)!;
      return (JSON.parse(m[1]!.replace(/\\u003c/g, "<")) as { "@graph"?: Noeud[] } & Noeud)[
        "@graph"
      ]?.[0]
        ? ((JSON.parse(m[1]!) as { "@graph": Noeud[] })["@graph"][0]!.author as Noeud)["@id"]
        : ((JSON.parse(m[1]!) as Noeud).author as Noeud)["@id"];
    };
    expect(auteurDe(`${SITE}/#organization`)).toBe(`${SITE}/#organization`);
    expect(auteurDe()).toBe(FOUNDER_PERSON_ID);
  });
});
