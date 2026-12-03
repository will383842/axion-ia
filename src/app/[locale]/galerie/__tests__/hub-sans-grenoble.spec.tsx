// @vitest-environment node
/** Le hub ne montre Grenoble nulle part : le `where` l'exclut avant même la grille. */
import { describe, expect, it, vi } from "vitest";

const { findMany, count } = vi.hoisted(() => ({
  findMany: vi.fn().mockResolvedValue([]),
  count: vi.fn().mockResolvedValue(0),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { imageAsset: { findMany, count } } }));
vi.mock("next/navigation", () => ({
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
import { SANS_IMAGES_RETIREES } from "@/lib/galerie/images-retirees";
import { exclureGrenobleDuHub } from "@/lib/galerie/sans-grenoble";

describe("hub : Grenoble exclu", () => {
  it("la requête de la liste et du total porte l'exclusion", async () => {
    await GalleryIndexPage({
      params: Promise.resolve({ locale: "fr" }),
      searchParams: Promise.resolve({}),
    });
    // Un seul AND : images retirées ET Grenoble.
    const attendu = [SANS_IMAGES_RETIREES, ...exclureGrenobleDuHub()];
    expect(findMany.mock.calls[0]![0].where.AND).toEqual(attendu);
    expect(count.mock.calls[0]![0].where.AND).toEqual(attendu);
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
