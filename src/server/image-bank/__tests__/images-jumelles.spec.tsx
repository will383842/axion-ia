// @vitest-environment node
/**
 * Images jumelles (même visuel, deux fiches) : la jumelle reste en ligne et indexable, sa canonique
 * vise la principale, elle quitte le plan du site, et les voisines n'en montrent qu'une par groupe.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findMany: vi.fn(),
  update: vi.fn(),
  findUnique: vi.fn(),
}));
const refonte = vi.hoisted(() => ({ active: false }));
const file = vi.hoisted(() => ({ add: vi.fn(async () => undefined), controle: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAssetTranslation: { findFirst: bd.findFirst, update: bd.update },
    imageAsset: { findMany: bd.findMany, findUnique: bd.findUnique, updateMany: vi.fn() },
  },
}));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next/image", () => ({ getImageProps: () => ({ props: {} }) }));
vi.mock("@/components/galerie/GalleryGrid", () => ({ GalleryGrid: () => null }));
vi.mock("@/server/queue/queues", () => ({ contentIndexNowQueue: { add: file.add } }));
vi.mock("@/server/seo-pilotage/controle-publication/planifier", () => ({
  planifierControlePublication: file.controle,
}));
vi.mock("@/server/epingles/sitemap", () => ({
  lireEpinglesPourSitemap: async () => [],
  entreesEpinglesSitemap: () => [],
}));
vi.mock("@/lib/i18n/en-to-fr-redirect", () => ({ isEnLocaleDisabled: () => true }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => refonte.active,
  avecApercu: (_: string, meta: unknown) => meta,
}));

import ImageDetailPublicPage, { generateMetadata } from "@/app/[locale]/galerie/[slug]/page";
import { IMAGES_PHARES } from "@/app/_llms/images-phares";
import { GET } from "@/app/sitemaps/images-fr.xml/route";
import { IMAGES_JUMELLES, principaleDe, sansJumelles } from "@/content/galerie/images-jumelles";
import { IMAGES_MASQUEES, imageEstMasquee } from "@/content/galerie/images-masquees";
import { SLUGS_IMAGES_RETIREES, estImageRetiree } from "@/lib/galerie/images-retirees";
import { REDIRECTIONS_DOUBLONS, RENOMMAGES_SLUG } from "@/lib/galerie/redirections-g9-3";
import { slugCanoniqueJumelle } from "@/server/image-bank/indexabilite";
import { imageBankService } from "@/server/image-bank/services/image-bank.service";
import { urlContactLicenceImages, urlLicenceDesImages } from "@/lib/licence-images";

const PAIRES = Object.entries(IMAGES_JUMELLES);
const [JUMELLE, PRINCIPALE] = PAIRES[0]!;
/** Deux jumelles d'une même principale. */
const LOGO = "axion-ia-logo-horizontal-fond-blanc";
const [LOGO_A, LOGO_B] = PAIRES.filter(([, p]) => p === LOGO).map(([j]) => j) as [string, string];

function image(slug: string, description = "x".repeat(120)) {
  const tr = {
    languageCode: "fr",
    slug,
    title: slug,
    alt: slug,
    caption: null,
    description,
    aiSummary: null,
    metaTitle: null,
    metaDescription: null,
    ogTitle: null,
    ogDescription: null,
  };
  const d = new Date("2026-12-01");
  return {
    id: `id-${slug}`,
    slug,
    filePath: `/images/${slug}.webp`,
    module: null,
    targetCity: null,
    geoPlacename: null,
    keywordsPrimary: null,
    keywordsSecondary: null,
    width: 1200,
    height: 1200,
    publishedAt: d,
    updatedAt: d,
    createdAt: d,
    translations: [tr],
    tags: [],
    copyrightHolder: "Axion-IA",
    licenseType: "cc-by-4.0",
    licenseUrl: null,
    fileFormat: "webp",
  };
}
const enBase = (...images: ReturnType<typeof image>[]) => {
  bd.findMany.mockResolvedValue(images);
  bd.findFirst.mockImplementation(async ({ where }: { where: { slug: string } }) => {
    const i = images.find((x) => x.slug === where.slug);
    return i ? { ...i.translations[0], image: i } : null;
  });
};
const meta = (slug: string) =>
  generateMetadata({ params: Promise.resolve({ locale: "fr" as const, slug }) });
/** La VRAIE page, rendue en HTML (`notFound()` lève), avec les nœuds de son JSON-LD. */
async function rendre(slug: string) {
  const page = await ImageDetailPublicPage({
    params: Promise.resolve({ locale: "fr" as const, slug }),
  });
  const html = renderToStaticMarkup(page as React.ReactElement);
  const noeuds = [
    ...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
  ].flatMap(
    (m) =>
      (JSON.parse(m[1]!) as { "@graph"?: Record<string, unknown>[] })["@graph"] ?? [
        JSON.parse(m[1]!) as Record<string, unknown>,
      ],
  );
  const noeud = (type: string) => noeuds.find((n) => n["@type"] === type)!;
  return { html, noeud };
}
const adresse = (slug: string) => expect.stringMatching(new RegExp(`/fr/galerie/${slug}$`));

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@localhost:5432/x");
  vi.clearAllMocks();
});

describe("liste des jumelles", () => {
  const ancien = new Map(Object.entries(RENOMMAGES_SLUG).map(([a, n]) => [n, a]));

  it("ni chaîne ni boucle : une principale n'est jamais une jumelle", () => {
    for (const [j, p] of PAIRES) {
      expect(p, j).not.toBe(j);
      expect(principaleDe(p), `${j} -> ${p}`).toBeNull();
    }
  });

  it("aucune jumelle écrite deux fois (la seconde ligne effacerait la première)", () => {
    const source = readFileSync("src/content/galerie/images-jumelles.ts", "utf8");
    expect(source.match(/^ {2}\[`\$\{A\}/gm)).toHaveLength(PAIRES.length);
  });

  it("chaque slug désigne une fiche connue et un fichier du dépôt", () => {
    const fiches = new Set(
      (
        JSON.parse(
          readFileSync("docs/image-bank/propositions-essai/fiches-validees.json", "utf8"),
        ) as { slug: string }[]
      ).map((f) => f.slug),
    );
    for (const slug of PAIRES.flat()) {
      expect(fiches.has(slug), slug).toBe(true);
      const fichier = `${ancien.get(slug) ?? slug}.webp`;
      expect(existsSync(path.join("public/images", fichier)), fichier).toBe(true);
    }
  });

  it("ni jumelle ni principale cachée, retirée ou redirigée", () => {
    for (const slug of PAIRES.flat()) {
      expect(imageEstMasquee(slug), slug).toBe(false);
      expect(estImageRetiree(slug), slug).toBe(false);
      expect(Object.hasOwn(REDIRECTIONS_DOUBLONS, slug), slug).toBe(false);
      expect(Object.hasOwn(RENOMMAGES_SLUG, slug), slug).toBe(false);
    }
  });

  it("llms.txt ne cite aucune jumelle", () => {
    for (const i of IMAGES_PHARES) expect(principaleDe(i.slug), i.slug).toBeNull();
  });

  it("slug inconnu ou nom hérité d'Object : pas une jumelle", () => {
    for (const s of ["inconnu", "constructor", "", null, undefined])
      expect(principaleDe(s)).toBeNull();
  });
});

describe("slugCanoniqueJumelle", () => {
  const fiche = (slug: string, description = "x".repeat(120)) => ({
    slug,
    description,
    aiSummary: null,
    image: { module: null, targetCity: null, geoPlacename: null },
  });

  it("principale en ligne : son slug ; image ordinaire : null, sans lecture", async () => {
    expect(await slugCanoniqueJumelle(JUMELLE, (s) => fiche(s))).toBe(PRINCIPALE);
    const lire = vi.fn();
    expect(await slugCanoniqueJumelle(PRINCIPALE, lire)).toBeNull();
    expect(lire).not.toHaveBeenCalled();
  });

  it("principale absente, non indexable ou cachée : la jumelle garde sa propre canonique", async () => {
    expect(await slugCanoniqueJumelle(JUMELLE, () => null)).toBeNull();
    expect(await slugCanoniqueJumelle(JUMELLE, (s) => fiche(s, "court"))).toBeNull();
    const cachee = IMAGES_MASQUEES[0]!.slug;
    expect(await slugCanoniqueJumelle(JUMELLE, () => fiche(cachee))).toBeNull();
  });
});

describe("page de la fiche", () => {
  it("jumelle : reste indexable, canonique, hreflang et og:url vers la principale", async () => {
    enBase(image(JUMELLE), image(PRINCIPALE));
    const m = await meta(JUMELLE);
    expect(m.robots).toMatchObject({ index: true, follow: true });
    expect(m.alternates?.canonical).toEqual(adresse(PRINCIPALE));
    expect(m.alternates?.languages).toEqual({
      "fr-FR": adresse(PRINCIPALE),
      "x-default": adresse(PRINCIPALE),
    });
    expect(m.openGraph?.url).toEqual(adresse(PRINCIPALE));
  });

  it("principale : canonique d'elle-même", async () => {
    enBase(image(JUMELLE), image(PRINCIPALE));
    expect((await meta(PRINCIPALE)).alternates?.canonical).toEqual(adresse(PRINCIPALE));
  });

  it("principale hors ligne : la jumelle redevient sa propre canonique", async () => {
    enBase(image(JUMELLE));
    expect((await meta(JUMELLE)).alternates?.canonical).toEqual(adresse(JUMELLE));
  });

  it("la lecture de la principale exige une image publiée et active", async () => {
    enBase(image(JUMELLE), image(PRINCIPALE));
    await meta(JUMELLE);
    const lecture = bd.findFirst.mock.calls.find(([a]) => a.where.slug === PRINCIPALE)![0];
    expect(lecture.where).toMatchObject({
      isPublished: true,
      image: { isActive: true, deletedAt: null, publishedAt: { not: null } },
      // Une image retirée répond par une 301 : jamais une canonique vers elle.
      AND: [{ slug: { notIn: [...SLUGS_IMAGES_RETIREES] } }],
    });
  });

  it("panne pendant la lecture de la principale : page servie, canonique d'elle-même", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    enBase(image(JUMELLE));
    const lire = bd.findFirst.getMockImplementation()!;
    bd.findFirst.mockImplementation(async (a) => {
      if (a.where.slug === PRINCIPALE) throw new Error("base coupée");
      return lire(a);
    });
    expect((await meta(JUMELLE)).alternates?.canonical).toEqual(adresse(JUMELLE));
    expect((await rendre(JUMELLE)).html).toContain("<h1");
  });
});

describe.each([
  ["gabarit actuel", false],
  ["gabarit 2027", true],
])("page rendue et données structurées, %s", (_nom, active) => {
  beforeEach(() => {
    refonte.active = active;
    return () => {
      refonte.active = false;
    };
  });

  const adresses = async (slug: string) => {
    const { html, noeud } = await rendre(slug);
    expect(html.match(/<h1/g)).toHaveLength(1);
    const fil = noeud("BreadcrumbList").itemListElement as { item: string }[];
    return {
      page: noeud("WebPage"),
      image: noeud("ImageObject"),
      declarees: [
        noeud("WebPage").url,
        noeud("ImageObject").url,
        noeud("ImageObject").acquireLicensePage,
        fil.at(-1)!.item,
      ],
    };
  };

  it("chaque jumelle est servie ; ses `url` déclarées sont sa canonique et son og:url", async () => {
    for (const [j, p] of PAIRES) {
      enBase(image(j), image(p));
      const m = await meta(j);
      const { declarees, page, image: noeudImage } = await adresses(j);
      expect(m.alternates?.canonical, j).toEqual(adresse(p));
      expect(m.openGraph?.url, j).toBe(m.alternates?.canonical);
      // Un logo (ou une image réservée) renvoie sa licence vers le contact, jamais vers une fiche.
      const acq = noeudImage.acquireLicensePage;
      if (acq === urlContactLicenceImages()) {
        expect(noeudImage.license, j).toBe(urlLicenceDesImages());
      }
      for (const url of declarees.filter((u) => u !== undefined && u !== urlContactLicenceImages()))
        expect(new URL(String(url)).pathname, j).toBe(`/fr/galerie/${p}`);
      // Fichier et identifiants : ceux de la fiche affichée, sans conflit avec la principale.
      expect(noeudImage.contentUrl, j).toContain(`/images/${j}.webp`);
      expect(noeudImage["@id"], j).toEqual(expect.stringMatching(new RegExp(`/${j}#image$`)));
      expect(page.mainEntity, j).toEqual({ "@id": noeudImage["@id"] });
    }
  });

  it("principale en ligne, ou jumelle sans principale : adresses d'elle-même", async () => {
    enBase(image(JUMELLE), image(PRINCIPALE));
    for (const url of (await adresses(PRINCIPALE)).declarees)
      expect(url).toEqual(adresse(PRINCIPALE));
    for (const base of [[image(JUMELLE)], [image(JUMELLE), image(PRINCIPALE, "court")]]) {
      enBase(...base);
      const m = await meta(JUMELLE);
      expect(m.alternates?.canonical).toEqual(adresse(JUMELLE));
      expect(m.openGraph?.url).toEqual(adresse(JUMELLE));
      for (const url of (await adresses(JUMELLE)).declarees) expect(url).toEqual(adresse(JUMELLE));
    }
  });
});

describe("plan du site d'images", () => {
  const plan = async () => (await GET()).text();

  it("annonce la principale, ni la page ni l'image de la jumelle", async () => {
    enBase(image(JUMELLE), image(PRINCIPALE));
    const xml = await plan();
    expect(xml).toContain(`/fr/galerie/${PRINCIPALE}</loc>`);
    expect(xml).not.toContain(JUMELLE);
  });

  it("toute la liste en base : aucune jumelle annoncée, chaque principale une seule fois", async () => {
    const principales = [...new Set(PAIRES.map(([, p]) => p))];
    enBase(...[...PAIRES.map(([j]) => j), ...principales].map((s) => image(s)));
    const xml = await plan();
    for (const [j] of PAIRES) {
      expect(xml, j).not.toContain(`/galerie/${j}<`);
      expect(xml, j).not.toContain(`/images/${j}.webp`);
    }
    for (const p of principales) expect(xml.split(`/fr/galerie/${p}</loc>`), p).toHaveLength(2);
  });

  it("principale absente ou non indexable : la jumelle est annoncée", async () => {
    enBase(image(JUMELLE));
    expect(await plan()).toContain(`/fr/galerie/${JUMELLE}</loc>`);
    enBase(image(JUMELLE), image(PRINCIPALE, "court"));
    expect(await plan()).toContain(`/fr/galerie/${JUMELLE}</loc>`);
  });
});

describe("images voisines", () => {
  const voisines = async (slug: string, pool: string[], limit = 10) => {
    bd.findMany.mockResolvedValue(pool.map((s) => image(s)));
    const res = await imageBankService.findRelatedImages({
      imageId: `id-${slug}`,
      slug,
      lang: "fr",
      limit,
    });
    return res.map((r) => r.translations[0]?.slug);
  };

  it("une seule image par groupe, la principale ; la place libérée est rendue", async () => {
    const res = await voisines("zz-courante", [JUMELLE, PRINCIPALE, "zz-autre"], 2);
    expect(res.sort()).toEqual([PRINCIPALE, "zz-autre"].sort());
  });

  it("sur la fiche d'une image, aucune de ses jumelles, dans les deux sens", async () => {
    expect(await voisines(PRINCIPALE, [JUMELLE, "zz-autre"])).toEqual(["zz-autre"]);
    expect(await voisines(JUMELLE, [PRINCIPALE, "zz-autre"])).toEqual(["zz-autre"]);
    expect(await voisines(LOGO_A, [LOGO_B, LOGO, "zz-autre"])).toEqual(["zz-autre"]);
  });

  it("deux jumelles sans leur principale : une seule reste, l'ordre est gardé", () => {
    expect(sansJumelles(["b", LOGO_B, LOGO_A, "a"], (s) => s)).toEqual(["b", LOGO_B, "a"]);
  });
});

describe("publication depuis la console", () => {
  /** Traduction publiée et image, telles que la publication les lit pour juger l'indexation. */
  const publiee = (slug: string) => ({ slug, description: "x".repeat(120), aiSummary: null });
  beforeEach(() => {
    bd.findUnique.mockResolvedValue({ module: "audits", targetCity: null, geoPlacename: null });
  });

  it("sans principale en ligne, la jumelle publiée est annoncée comme une autre", async () => {
    enBase(image(JUMELLE));
    bd.update.mockResolvedValue(publiee(JUMELLE));
    await imageBankService.publish("id", "fr");
    expect(file.add).toHaveBeenCalledTimes(1);
    expect(file.controle).toHaveBeenCalledTimes(1);
  });

  it("une jumelle publiée n'est ni annoncée à IndexNow ni contrôlée ; une autre l'est", async () => {
    enBase(image(JUMELLE), image(PRINCIPALE));
    bd.update.mockResolvedValue(publiee(JUMELLE));
    await imageBankService.publish("id", "fr");
    expect(file.add).not.toHaveBeenCalled();
    expect(file.controle).not.toHaveBeenCalled();
    bd.update.mockResolvedValue(publiee(PRINCIPALE));
    await imageBankService.publish("id", "fr");
    expect(file.add).toHaveBeenCalledTimes(1);
    expect(file.controle).toHaveBeenCalledTimes(1);
  });
});
