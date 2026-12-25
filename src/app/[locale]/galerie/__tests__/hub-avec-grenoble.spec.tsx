// @vitest-environment node
/** Le hub liste Grenoble comme toute autre ville : aucune requête ne l'écarte, la page la montre. */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const SLUG = "axion-ia-hero-ville-grenoble-consultant-ia-formation-pme";
const { findMany, count, groupBy, corps } = vi.hoisted(() => ({
  corps: { nouveau: false },
  findMany: vi.fn(),
  count: vi.fn(),
  groupBy: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { imageAsset: { findMany, count, groupBy } } }));
vi.mock("next/navigation", () => ({
  permanentRedirect: () => {
    throw new Error("NEXT_REDIRECT");
  },
  notFound: () => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: unknown }) => (
    <a href={href}>{children as never}</a>
  ),
}));
vi.mock("@/components/galerie/GalleryGrid", () => ({ GalleryGrid: () => null }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => corps.nouveau,
  avecApercu: (_: string, meta: unknown) => meta,
}));

import GalleryIndexPage, { generateMetadata } from "../page";
import { SANS_IMAGES_RETIREES } from "@/lib/galerie/images-retirees";
import { SANS_IMAGES_MASQUEES } from "@/lib/galerie/sans-masquees";
import { rubriquesGaleriePourLlms } from "@/app/_llms/rubriques-galerie";

const TEXTE = "Une description assez longue pour être substantielle. ".repeat(4);
const DATE = new Date("2026-12-01T00:00:00.000Z");
const GRENOBLE = {
  id: "img-38",
  slug: SLUG,
  module: "ville",
  targetCity: "Grenoble",
  geoPlacename: "Grenoble, France",
  filePath: `/images/${SLUG}.webp`,
  thumbnailPath: null,
  fileHash: "abc",
  width: 1254,
  height: 1254,
  licenseType: "CC_BY_4_0",
  licenseUrl: null,
  copyrightHolder: null,
  publishedAt: DATE,
  createdAt: DATE,
  updatedAt: DATE,
  translations: [
    {
      languageCode: "fr",
      slug: SLUG,
      title: "Consultant IA à Grenoble",
      alt: "Affiche",
      description: TEXTE,
      aiSummary: TEXTE,
    },
  ],
};

const props = (searchParams: Record<string, string>) => ({
  params: Promise.resolve({ locale: "fr" as const }),
  searchParams: Promise.resolve(searchParams),
});
const rendre = async (vue: Record<string, string>) =>
  renderToStaticMarkup(await GalleryIndexPage(props(vue)));
const requetes = () => [...findMany.mock.calls, ...count.mock.calls, ...groupBy.mock.calls];

beforeEach(() => {
  vi.clearAllMocks();
  findMany.mockResolvedValue([GRENOBLE]);
  count.mockResolvedValue(1);
  groupBy.mockResolvedValue([{ module: "ville", _count: { _all: 1 } }]);
});

describe.each([
  ["corps actuel", false],
  ["corps 2027", true],
])("hub, %s : Grenoble présente", (_, nouveau) => {
  beforeEach(() => {
    corps.nouveau = nouveau;
  });

  it.each([
    ["hub nu", {}],
    ["rubrique des villes", { module: "ville" }],
    ["région", { module: "ville", region: "auvergne-rhone-alpes" }],
  ])("%s : aucune requête (liste, compteurs, métadonnées) n'écarte Grenoble", async (_, vue) => {
    await generateMetadata(props(vue));
    await GalleryIndexPage(props(vue));
    expect(requetes().length).toBeGreaterThanOrEqual(3);
    for (const [arg] of requetes()) expect(JSON.stringify(arg.where)).not.toMatch(/grenobl/i);
    // Les autres exclusions du hub restent en place.
    expect(count.mock.calls.at(-1)![0].where.AND).toEqual(
      expect.arrayContaining([SANS_IMAGES_RETIREES, SANS_IMAGES_MASQUEES]),
    );
  });

  it("vue région : Auvergne-Rhône-Alpes retient l'image, une autre région non", async () => {
    const idsRetenus = async (region: string) => {
      count.mockClear();
      await GalleryIndexPage(props({ module: "ville", region }));
      return count.mock.calls[0]![0].where.AND.at(-1);
    };
    expect(await idsRetenus("auvergne-rhone-alpes")).toEqual({ id: { in: [GRENOBLE.id] } });
    expect(await idsRetenus("bretagne")).toEqual({ id: { in: [] } });
  });

  it("hub nu : la ville est liée à sa fiche, sous sa région", async () => {
    const html = await rendre({});
    // Titre de la région : une ancre dans le corps actuel, un lien vers sa vue dans le corps 2027.
    const region = nouveau
      ? 'href="/fr/galerie?module=ville&amp;region=auvergne-rhone-alpes"'
      : 'id="ville-auvergne-rhone-alpes"';
    expect(html).toContain(region);
    expect(html.slice(html.indexOf(region))).toContain(
      `<a href="/fr/galerie/${SLUG}">Grenoble</a>`,
    );
  });

  it("JSON-LD : l'image figure dans le hub nu et dans les vues ville et région", async () => {
    for (const vue of [
      {},
      { module: "ville" },
      { module: "ville", region: "auvergne-rhone-alpes" },
    ])
      expect(
        [...(await rendre(vue)).matchAll(/<script[^>]*ld\+json[^>]*>(.*?)<\/script>/gs)]
          .map((m) => m[1])
          .join(""),
      ).toContain(SLUG);
  });

  it("rubrique des villes, 25 images : la page 2 est liée", async () => {
    count.mockResolvedValue(25);
    expect(await rendre({ module: "ville" })).toContain(
      'href="/fr/galerie?module=ville&amp;page=2"',
    );
  });

  it("llms.txt compte les rubriques sans écarter Grenoble non plus", async () => {
    await rubriquesGaleriePourLlms();
    const { where } = groupBy.mock.calls[0]![0];
    expect(where.AND).toEqual([SANS_IMAGES_RETIREES, SANS_IMAGES_MASQUEES]);
  });
});
