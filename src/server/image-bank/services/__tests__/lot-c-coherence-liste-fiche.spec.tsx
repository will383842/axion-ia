/**
 * Audit galerie, lot C (manque 3) : la liste et la fiche disent la même chose.
 * Un test par point ; chacun rougit sans le correctif correspondant.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/i18n/en-to-fr-redirect", () => ({ isEnLocaleDisabled: () => true }));

// Règle de titre d'une autre branche : un logo garde sa marque. Le code doit la suivre.
vi.mock("../../utils/title", () => ({
  IMAGE_TITLE_MAX_LENGTH: 60,
  cleanImageTitle: (titre: string, options: { logo?: boolean } = {}) =>
    options.logo ? titre : titre.replace(/\s*\|\s*Axion-IA\.com\s*$/i, ""),
}));

import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { GalleryGrid } from "@/components/galerie/GalleryGrid";
import { buildGalleryHubGraph, buildImageDetailGraph } from "../image-jsonld-graph.service";
import { ImageSeoService } from "../image-seo.service";
import { titreAffiche } from "../../utils/titre-affiche";

type Noeud = Record<string, unknown>;
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
const dates = {
  publishedAt: new Date("2026-01-02T10:00:00Z"),
  updatedAt: new Date("2026-01-03T10:00:00Z"),
  createdAt: new Date("2026-01-01T10:00:00Z"),
};
const base = {
  filePath: "images/x.webp",
  thumbnailPath: null,
  fileHash: "h",
  width: 1200,
  height: 675,
  fileFormat: "webp",
  fileSize: 1,
  copyrightHolder: null,
  licenseUrl: null,
  subjectOfUrl: null,
  subjectOfType: null,
  ...dates,
};
const tr = (slug: string, title: string) =>
  ({
    slug,
    languageCode: "fr",
    title,
    alt: "a",
    caption: "c",
    description: "d",
    metaTitle: null,
    metaDescription: null,
    embeddedText: null,
    aiSummary: null,
  }) as never;

const detail = (image: Noeud, translation: never) =>
  buildImageDetailGraph({
    image: image as never,
    translation,
    locale: "fr",
    cdnUrl: SITE,
    pageUrl: `${SITE}/fr/galerie/${(translation as Noeud).slug}`,
    breadcrumb: [{ name: "Accueil", url: SITE }],
  })["@graph"] as Noeud[];
const hub = (images: Noeud[], extra: Noeud = {}) =>
  buildGalleryHubGraph({
    locale: "fr",
    pageUrl: `${SITE}/fr/galerie`,
    hubModule: null,
    totalImages: 1,
    images: images as never,
    breadcrumb: [{ name: "Accueil", url: SITE }],
    ...extra,
  } as never)["@graph"] as Noeud[];
const imagesDeListe = (g: Noeud[]) =>
  g
    .filter((n) => n["@type"] === "ItemList")
    .flatMap((l) => (l.itemListElement as Array<{ item: Noeud }>).map((e) => e.item));

describe("lot C — (a) photo du fondateur : même créateur sur la liste et la fiche", () => {
  it("même @id, même nom, même type", () => {
    const slug = "williams-jullin-portrait";
    const image = { id: "f1", slug, module: "audits", licenseType: "all-rights-reserved", ...base };
    const fiche = detail(image, tr(slug, "Portrait")).find(
      (n) => n["@type"] === "ImageObject",
    ) as Noeud;
    const liste = imagesDeListe(
      hub([
        {
          id: "f1",
          slug,
          slugCanonique: slug,
          title: "Portrait",
          module: "audits",
          licenseType: "all-rights-reserved",
          ...base,
        },
      ]),
    )[0]!;
    expect((fiche.creator as Noeud)["@id"]).toBe(FOUNDER_PERSON_ID);
    expect(liste.creator).toEqual(fiche.creator);
  });

  it("image ordinaire : la liste ne cite que la référence à l'Organization", () => {
    const liste = imagesDeListe(
      hub([{ id: "o1", slug: "o", title: "O", module: "audits", licenseType: null, ...base }]),
    )[0]!;
    expect(liste.creator).toEqual({ "@id": `${SITE}/#organization` });
  });
});

describe("lot C — (b) logo : name = H1 = nom des grilles", () => {
  const logoImage = { id: "l1", slug: "logo", module: "logo", licenseType: null, ...base };
  const titre = "Logo Axion-IA.com | Axion-IA.com";
  const h1 = titreAffiche(titre, { module: "logo" });

  it("le H1 d'un logo garde sa marque (règle de title.ts), pas les autres images", () => {
    expect(h1).toBe(titre);
    expect(titreAffiche(titre, { module: "audits" })).toBe("Logo Axion-IA.com");
  });

  it("name du JSON-LD de la fiche et de la liste = H1", () => {
    const fiche = detail(logoImage, tr("logo", titre)).find(
      (n) => n["@type"] === "ImageObject",
    ) as Noeud;
    expect(fiche.name).toBe(h1);
    const liste = imagesDeListe(hub([{ ...logoImage, title: titre }]))[0]!;
    expect(liste.name).toBe(h1);
  });

  it("ImageSeoService.buildJsonLd : même name", () => {
    const schema = new ImageSeoService({
      siteUrl: SITE,
      siteName: "Axion-IA.com",
      organizationId: `${SITE}/#organization`,
    }).generateImageObjectJsonLd(logoImage as never, tr("logo", titre), "fr") as Noeud;
    expect(schema.name).toBe(h1);
  });

  it("la grille affiche le même nom", () => {
    const html = renderToStaticMarkup(
      <GalleryGrid
        images={[{ ...logoImage, lqipDataUri: null, translations: [tr("logo", titre)] }] as never}
        locale="fr"
        baseUrl={SITE}
      />,
    );
    expect(html).toContain(h1);
  });
});

describe("lot C — (c) `about` ne cite que de vraies pages de service", () => {
  it.each([
    ["audits", "/fr/audit#service"],
    ["implementations", "/fr/implementation#service"],
    ["interventions", "/fr/interventions#service"],
  ])("%s → %s", (hubModule, fin) => {
    const page = hub([], { hubModule }).find((n) =>
      ([] as unknown[]).concat(n["@type"]).includes("CollectionPage"),
    ) as Noeud;
    expect((page.about as Noeud)["@id"]).toBe(`${SITE}${fin}`);
  });
});
