/**
 * Une image MASQUÉE (`images-masquees.ts`) ne doit ressortir d'aucune lecture publique hors de
 * sa propre fiche : page presse, image d'article, lien de page ville, pages de service.
 * La fausse base applique les filtres `translations.none.slug.in` et `take` : sans
 * `SANS_IMAGES_MASQUEES` dans la requête, chaque test rougit.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { IMAGES_MASQUEES } from "@/content/galerie/images-masquees";

interface Filtre {
  translations?: { none?: { slug?: { in?: string[] } } };
}

const base = vi.hoisted(() => ({ lignes: [] as Array<{ translations: Array<{ slug: string }> }> }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: {
      findMany: async (args: { where?: { AND?: Filtre[] }; take?: number }) => {
        const exclus = new Set(
          (args.where?.AND ?? []).flatMap((f) => f.translations?.none?.slug?.in ?? []),
        );
        return base.lignes
          .filter((l) => !l.translations.some((t) => exclus.has(t.slug)))
          .slice(0, args.take);
      },
    },
  },
}));

import { assignHeroImage } from "@/server/content-gen/images/assign-hero-image";
import { fichesGaleriePourService, ficheGalerieDeVille } from "@/server/image-bank/liens-croises";
import { getPressGalleryImages } from "@/server/press/queries";

const MASQUEE = IMAGES_MASQUEES[0]!.slug;
const VISIBLE = "axion-ia-image-visible-temoin";

function ligne(slug: string, extra: Record<string, unknown> = {}) {
  return {
    id: slug,
    slug,
    module: "audits",
    filePath: `/illustrations/${slug}.webp`,
    thumbnailPath: null,
    avifPath: null,
    width: 1200,
    height: 800,
    keywordsPrimary: null,
    targetCity: null,
    targetRegion: null,
    targetSector: null,
    geoPlacename: null,
    isFeatured: false,
    translations: [
      {
        languageCode: "fr",
        slug,
        alt: slug,
        title: slug,
        description: "x".repeat(120),
        aiSummary: null,
      },
    ],
    ...extra,
  };
}

/** `n` images masquées en tête de liste, puis le témoin visible. */
function semer(n: number, extra: Record<string, unknown> = {}) {
  base.lignes = [...Array.from({ length: n }, () => ligne(MASQUEE, extra)), ligne(VISIBLE, extra)];
}

beforeEach(() => {
  base.lignes = [];
});

describe("lectures publiques : images masquées exclues", () => {
  it("page presse", async () => {
    semer(1);
    const images = await getPressGalleryImages("fr", 10);
    expect(images.map((i) => i.id)).toEqual([VISIBLE]);
  });

  it("image d'article : la masquée, pourtant mieux notée, n'est jamais choisie", async () => {
    base.lignes = [ligne(MASQUEE, { isFeatured: true }), ligne(VISIBLE)];
    const image = await assignHeroImage({ vertical: "audits" });
    expect(image?.assetId).toBe(VISIBLE);
  });

  it("page ville : les masquées n'occupent pas les places lues", async () => {
    semer(10, { module: "ville", targetCity: "Lyon" });
    expect(await ficheGalerieDeVille("lyon", "Lyon")).toBe(VISIBLE);
  });

  it("pages de service : les masquées n'occupent pas les places lues", async () => {
    semer(40);
    const fiches = await fichesGaleriePourService(["audits"]);
    expect(fiches.map((f) => f.slug)).toEqual([VISIBLE]);
  });
});
