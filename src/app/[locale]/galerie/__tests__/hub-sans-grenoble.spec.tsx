// @vitest-environment node
/** Le hub ne montre Grenoble nulle part : le `where` l'exclut avant même la grille. */
import { describe, expect, it, vi } from "vitest";

const { findMany, count, groupBy } = vi.hoisted(() => ({
  findMany: vi.fn().mockResolvedValue([]),
  count: vi.fn().mockResolvedValue(0),
  groupBy: vi.fn().mockResolvedValue([]),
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

import GalleryIndexPage from "../page";
import { exclureGrenobleDuHub } from "@/lib/galerie/sans-grenoble";
import { SANS_IMAGES_RETIREES } from "@/lib/galerie/images-retirees";

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_: string, meta: unknown) => meta,
}));

// La recherche des fiches `noindex` (textes seuls, rien d'affiché) n'est pas une requête de liste.
const listes = () =>
  findMany.mock.calls.filter(([a]) => !a.select?.translations?.select?.description);

describe("hub : Grenoble exclu", () => {
  it("la requête de la liste et du total porte l'exclusion", async () => {
    findMany.mockClear();
    count.mockClear();
    await GalleryIndexPage({
      params: Promise.resolve({ locale: "fr" }),
      searchParams: Promise.resolve({ module: "audits" }),
    });
    const attendu = [SANS_IMAGES_RETIREES, ...exclureGrenobleDuHub()];
    expect(listes()[0]![0].where.AND).toEqual(expect.arrayContaining(attendu));
    expect(count.mock.calls[0]![0].where.AND).toEqual(expect.arrayContaining(attendu));
  });

  it("les requêtes du hub en sections portent aussi l'exclusion, villes comprises", async () => {
    findMany.mockClear();
    groupBy.mockClear();
    await GalleryIndexPage({
      params: Promise.resolve({ locale: "fr" }),
      searchParams: Promise.resolve({}),
    });
    const attendu = [SANS_IMAGES_RETIREES, ...exclureGrenobleDuHub()];
    const requetes = [...listes(), ...groupBy.mock.calls];
    expect(requetes.length).toBeGreaterThanOrEqual(4);
    for (const [arg] of requetes) expect(arg.where.AND).toEqual(expect.arrayContaining(attendu));
  });

  it("l'exclusion couvre ville, lieu, slug et titre FR, sans exclure les champs nuls", () => {
    const json = JSON.stringify(exclureGrenobleDuHub());
    for (const champ of ["targetCity", "geoPlacename", "slug", "title"]) {
      expect(json).toContain(champ);
    }
    expect(json).toContain("grenobl");
    expect(json).toContain('"targetCity":null');
    expect(json).toContain('"geoPlacename":null');
  });
});
