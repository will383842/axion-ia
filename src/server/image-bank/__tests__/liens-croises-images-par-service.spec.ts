/**
 * IMAGES-168 — les pages d'offre montrent des images dans le sujet. La fausse base applique les
 * filtres `module`, `translations.some.slug`, l'ordre (mise en avant, puis date) et `take`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { imageEstMasquee } from "@/content/galerie/images-masquees";
import { IMAGES_PAR_SERVICE } from "@/content/galerie/images-par-service";
import textesDesImages from "@/content/galerie/textes-des-images.json";
import { TEXTES_PHOTOS_FONDATEUR } from "@/content/galerie/textes-photos-fondateur";

interface Args {
  where: { module: { in: string[] }; translations: { some: { slug?: { in: string[] } } } };
  take: number;
}
interface Ligne {
  module: string;
  isFeatured: boolean;
  publishedAt: number;
  translations: Array<{ slug: string }>;
}

const base = vi.hoisted(() => ({ lignes: [] as unknown[], requetes: 0 }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: {
      findMany: async ({ where, take }: Args) => {
        base.requetes += 1;
        const slugs = where.translations.some.slug?.in;
        return (base.lignes as Ligne[])
          .filter((l) => where.module.in.includes(l.module))
          .filter((l) => !slugs || l.translations.some((t) => slugs.includes(t.slug)))
          .sort(
            (a, b) => Number(b.isFeatured) - Number(a.isFeatured) || b.publishedAt - a.publishedAt,
          )
          .slice(0, take);
      },
    },
  },
}));

import { fichesGaleriePourService } from "@/server/image-bank/liens-croises";

const MISE_EN_PLACE = IMAGES_PAR_SERVICE["implementations"]!;
const JOURNEE = IMAGES_PAR_SERVICE["audits+interventions"]!;
const REFERENCEMENT = "axion-ia-referencement-seo-geo-visible-google-ia";

function ligne(slug: string, module: string, extra: Record<string, unknown> = {}) {
  return {
    module,
    filePath: `/images/${slug}.webp`,
    width: 1200,
    height: 800,
    targetCity: null,
    geoPlacename: null,
    isFeatured: false,
    publishedAt: 1,
    translations: [
      { languageCode: "fr", slug, alt: slug, description: "x".repeat(120), aiSummary: null },
    ],
    ...extra,
  };
}

const autres = (n: number, module: string) =>
  Array.from({ length: n }, (_, i) =>
    ligne(`axion-ia-autre-${module}-${i}`, module, { publishedAt: 100 - i }),
  );

async function slugs(modules: string[]) {
  return (await fichesGaleriePourService(modules)).map((f) => f.slug);
}

beforeEach(() => {
  base.lignes = [];
  base.requetes = 0;
});

describe("mise en place", () => {
  const referencement = () =>
    ligne(REFERENCEMENT, "implementations", { isFeatured: true, publishedAt: 9999 });

  it("les 4 préférées sortent dans l'ordre, même au-delà des 40 premières", async () => {
    base.lignes = [
      referencement(),
      ...autres(50, "implementations"),
      // Dates croissantes : l'ordre de la base est l'inverse de l'ordre voulu.
      ...MISE_EN_PLACE.preferees.map((s, i) => ligne(s, "implementations", { publishedAt: i - 9 })),
    ];
    expect(await slugs(["implementations"])).toEqual(MISE_EN_PLACE.preferees);
  });

  it("l'image de référencement n'apparaît jamais, même en complément", async () => {
    base.lignes = [referencement(), ...autres(2, "implementations")];
    expect(await slugs(["implementations"])).toEqual([
      "axion-ia-autre-implementations-0",
      "axion-ia-autre-implementations-1",
    ]);
  });
});

describe("Journée IA", () => {
  const semer = (preferees: ReadonlyArray<string>) => {
    base.lignes = [
      ...autres(45, "audits"),
      ...preferees.map((s, i) =>
        ligne(s, i === 3 ? "audits" : "interventions", { publishedAt: i - 9 }),
      ),
    ];
  };

  it("les 4 préférées dans l'ordre, quel que soit l'ordre des deux modules", async () => {
    semer(JOURNEE.preferees);
    expect(await slugs(["audits", "interventions"])).toEqual(JOURNEE.preferees);
    expect(await slugs(["interventions", "audits"])).toEqual(JOURNEE.preferees);
  });

  it.each([
    ["absente", null],
    ["masquée", { slug: "axion-ia-graphique-adoption-ia-72-pourcent-2024-mckinsey-dataviz" }],
    ["non indexable", { description: "court" }],
  ])("une préférée %s est remplacée par la suivante, sans doublon", async (_cas, defaut) => {
    semer(JOURNEE.preferees);
    const lignes = base.lignes as ReturnType<typeof ligne>[];
    const premiere = lignes[45]!;
    if (defaut) Object.assign(premiere.translations[0]!, defaut);
    else lignes.splice(45, 1);
    const recues = await slugs(["audits", "interventions"]);
    expect(recues).toEqual([...JOURNEE.preferees.slice(1), "axion-ia-autre-audits-0"]);
    expect(new Set(recues).size).toBe(4);
  });
});

describe("services sans liste : rien ne change", () => {
  it.each(["audits", "interventions", "un-a-un"])(
    "%s : une seule requête, ordre de la base",
    async (module) => {
      base.lignes = autres(6, module);
      expect(await slugs([module])).toEqual(
        [0, 1, 2, 3].map((i) => `axion-ia-autre-${module}-${i}`),
      );
      expect(base.requetes).toBe(1);
    },
  );
});

describe("les listes ne nomment que des images montrables", () => {
  const connus = new Set([
    ...textesDesImages.map((t) => t.slug),
    ...Object.keys(TEXTES_PHOTOS_FONDATEUR),
  ]);
  const tous = Object.values(IMAGES_PAR_SERVICE).flatMap((s) => [...s.preferees, ...s.ecartees]);

  it.each(tous)("%s existe et n'est pas masquée", (slug) => {
    expect(connus).toContain(slug);
    expect(imageEstMasquee(slug)).toBe(false);
  });
});
