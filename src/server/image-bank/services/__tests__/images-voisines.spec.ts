// @vitest-environment node
/** Lot 3 — « Images voisines » : jamais une image cachée ; classées par proximité, ordre stable. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ pool: [] as unknown[], findMany: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: { imageAsset: { findMany: bd.findMany } } }));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ contentIndexNowQueue: {} }));
vi.mock("@/server/seo-pilotage/controle-publication/planifier", () => ({
  planifierControlePublication: vi.fn(),
}));

import { FAMILLE_DES_IMAGES_2027 } from "@/content/galerie/classement";
import { IMAGES_MASQUEES } from "@/content/galerie/images-masquees";
import { SANS_IMAGES_MASQUEES } from "@/lib/galerie/sans-masquees";
import { imageBankService } from "../image-bank.service";

const A = "axion-ia-";
const famille = (cle: string) =>
  Object.keys(FAMILLE_DES_IMAGES_2027).filter((s) => FAMILLE_DES_IMAGES_2027[s] === cle);
const charges = famille("charges-couts");
const archi = famille("architecture-ia");

function ligne(slug: string, extra: Record<string, unknown> = {}) {
  return {
    id: `id-${slug}`,
    module: "proposition",
    isFeatured: false,
    embedCount: 0,
    keywordsPrimary: null,
    keywordsSecondary: null,
    translations: [{ slug, languageCode: "fr", title: slug, description: "x".repeat(120) }],
    ...extra,
  };
}

async function voisines(slug: string, module = "proposition", limit = 4) {
  const res = await imageBankService.findRelatedImages({
    imageId: `id-${slug}`,
    slug,
    lang: "fr",
    module,
    limit,
  });
  return res.map((r) => r.translations[0]?.slug);
}

beforeEach(() => {
  bd.findMany.mockReset();
  bd.findMany.mockImplementation(async () => bd.pool);
});

describe("images voisines", () => {
  it("la requête exclut les images cachées", async () => {
    bd.pool = [];
    await voisines(charges[0]!);
    const where = bd.findMany.mock.calls[0]![0].where;
    expect(JSON.stringify(where)).toContain(JSON.stringify(SANS_IMAGES_MASQUEES));
  });

  it("une image de IMAGES_MASQUEES n'est jamais rendue", async () => {
    const cachee = IMAGES_MASQUEES[0]!.slug;
    bd.pool = [ligne(charges[0]!), ligne(cachee), ligne(charges[1]!)];
    const res = await voisines(charges[0]!);
    expect(res).not.toContain(cachee);
    expect(res).toContain(charges[1]);
  });

  it("une page que `isGalleryPageIndexable` refuse n'est jamais proposée (ville, texte court)", async () => {
    const [ok, lyon, nanterre, court] = [`${A}ok`, `${A}lyon`, `${A}nanterre`, `${A}court`];
    bd.pool = [
      ligne(ok),
      ligne(lyon, { module: "ville", targetCity: "Lyon, France" }),
      ligne(nanterre, { module: "ville", targetCity: "Nanterre, France" }),
      ligne(court, { translations: [{ slug: court, title: court, description: "court" }] }),
    ];
    expect((await voisines(`${A}courante`)).sort()).toEqual([lyon, ok]);
  });

  it("une page anglaise garde ses voisines : la langue seule n'écarte rien", async () => {
    bd.pool = [ligne(`${A}ok`)];
    const res = await imageBankService.findRelatedImages({
      imageId: "id-courante",
      slug: `${A}courante`,
      lang: "en",
    });
    expect(res).toHaveLength(1);
  });

  it("les fiches à pourcentage sans source ne sont jamais proposées en voisines", async () => {
    const cachees = [
      `${A}automatisation-ia-performance-86-pourcent-gain-temps-couts-carre`,
      `${A}proposition-globe-4-services-formations-audit-implementations-carre`,
      `${A}veille-marches-publics-47000-sources-opportunites-ia-banniere`,
    ];
    bd.pool = [...cachees, charges[1]!].map((s) => ligne(s));
    expect(await voisines(charges[0]!)).toEqual([charges[1]]);
  });

  it("deux fiches de familles différentes n'ont pas la même liste", async () => {
    const tous = [...charges, ...archi, `${A}zz-autre`];
    bd.pool = tous.map((s) => ligne(s));
    const a = await voisines(charges[0]!, "proposition", 4);
    const b = await voisines(archi[0]!, "proposition", 4);
    expect(a).not.toEqual(b);
    // La famille passe avant la rubrique : les 4 voisines viennent de la même famille.
    expect(a.every((s) => FAMILLE_DES_IMAGES_2027[s!] === "charges-couts")).toBe(true);
    expect(b.every((s) => FAMILLE_DES_IMAGES_2027[s!] === "architecture-ia")).toBe(true);
  });

  it("les mots-clés communs priment sur la rubrique seule", async () => {
    const [x, y, z] = [`${A}x`, `${A}y`, `${A}z`];
    bd.pool = [
      ligne(x, { keywordsPrimary: "devis relance" }),
      ligne(y, { keywordsPrimary: "relance client" }),
      ligne(z, { keywordsPrimary: "autre sujet" }),
    ];
    const res = await imageBankService.findRelatedImages({
      imageId: "id-courante",
      slug: `${A}courante`,
      lang: "fr",
      module: "proposition",
      keywordsPrimary: "relance devis",
      limit: 2,
    });
    expect(res.map((r) => r.translations[0]?.slug)).toEqual([x, y]);
  });

  it("l'ordre est stable : même liste quel que soit l'ordre de lecture, départage par slug", async () => {
    const slugs = [`${A}c`, `${A}a`, `${A}b`, `${A}d`];
    bd.pool = slugs.map((s) => ligne(s));
    const un = await voisines(`${A}courante`);
    bd.pool = [...slugs].reverse().map((s) => ligne(s));
    const deux = await voisines(`${A}courante`);
    expect(un).toEqual(deux);
    expect(un).toEqual([`${A}a`, `${A}b`, `${A}c`, `${A}d`]);
  });

  it("chaque image visible d'un petit jeu d'essai est liée par au moins une autre", async () => {
    const jeu = [...charges.slice(0, 3), ...archi.slice(0, 3)];
    bd.pool = jeu.map((s) => ligne(s));
    const liees = new Set<string>();
    for (const s of jeu) {
      bd.pool = jeu.filter((t) => t !== s).map((t) => ligne(t));
      for (const v of await voisines(s, "proposition", 3)) liees.add(v!);
    }
    expect([...liees].sort()).toEqual([...jeu].sort());
  });
});
