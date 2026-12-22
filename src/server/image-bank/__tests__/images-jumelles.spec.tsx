// @vitest-environment node
/**
 * Images jumelles (même visuel, deux fiches) : la jumelle reste en ligne et indexable, sa canonique
 * vise la principale, elle quitte le plan du site, et les voisines n'en montrent qu'une par groupe.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn() }));
const file = vi.hoisted(() => ({ add: vi.fn(async () => undefined), controle: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAssetTranslation: { findFirst: bd.findFirst, update: bd.update },
    imageAsset: { findMany: bd.findMany, updateMany: vi.fn() },
  },
}));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("next/navigation", () => ({ notFound: vi.fn() }));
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
  pageNouvelle: async () => false,
  avecApercu: (_: string, meta: unknown) => meta,
}));

import { generateMetadata } from "@/app/[locale]/galerie/[slug]/page";
import { IMAGES_PHARES } from "@/app/_llms/images-phares";
import { GET } from "@/app/sitemaps/images-fr.xml/route";
import { IMAGES_JUMELLES, principaleDe, sansJumelles } from "@/content/galerie/images-jumelles";
import { IMAGES_MASQUEES, imageEstMasquee } from "@/content/galerie/images-masquees";
import { estImageRetiree } from "@/lib/galerie/images-retirees";
import { REDIRECTIONS_DOUBLONS, RENOMMAGES_SLUG } from "@/lib/galerie/redirections-g9-3";
import { slugCanoniqueJumelle } from "@/server/image-bank/indexabilite";
import { imageBankService } from "@/server/image-bank/services/image-bank.service";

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
    });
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
  it("une jumelle publiée n'est ni annoncée à IndexNow ni contrôlée ; une autre l'est", async () => {
    bd.update.mockResolvedValue({ slug: JUMELLE });
    await imageBankService.publish("id", "fr");
    expect(file.add).not.toHaveBeenCalled();
    expect(file.controle).not.toHaveBeenCalled();
    bd.update.mockResolvedValue({ slug: PRINCIPALE });
    await imageBankService.publish("id", "fr");
    expect(file.add).toHaveBeenCalledTimes(1);
    expect(file.controle).toHaveBeenCalledTimes(1);
  });
});
