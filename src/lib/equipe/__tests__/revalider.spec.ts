import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  revalidateAndPurge: vi.fn(async (_c: string[], _r: unknown, _ctx: string) => ({
    cheminsRevalides: [],
    urlsPurgees: [],
    edgeConfigure: false,
    urlsEcartees: 0,
  })),
}));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({
  revalidateAndPurge: m.revalidateAndPurge,
}));

import { cheminsPublicsFiche } from "../chemins-publics";
import { revaliderFicheEquipe } from "../revalider";

const SEPT = [
  "/fr/equipe/camille",
  "/fr/equipe",
  "/sitemap/pages.xml",
  "/sitemaps/images-equipe.xml",
  "/sitemap-index.xml",
  "/llms.txt",
  "/llms-full.txt",
];

beforeEach(() => m.revalidateAndPurge.mockClear());

describe("revaliderFicheEquipe", () => {
  it("passe exactement les sept chemins publics à revalidateAndPurge", async () => {
    await revaliderFicheEquipe("camille");
    expect(m.revalidateAndPurge).toHaveBeenCalledWith(SEPT, m.revalidatePath, "equipe");
  });

  it("place les chemins supplémentaires en 3e position", async () => {
    await revaliderFicheEquipe("camille", ["/fr/implantations/auvergne-rhone-alpes"]);
    const chemins = m.revalidateAndPurge.mock.calls[0]![0] as string[];
    expect(chemins[2]).toBe("/fr/implantations/auvergne-rhone-alpes");
  });

  it("rend une promesse", () => {
    expect(revaliderFicheEquipe("camille")).toBeInstanceOf(Promise);
  });
});

describe("cheminsPublicsFiche", () => {
  it("rend la liste dans l'ordre, sans doublon, sans /sitemap.xml", () => {
    expect(cheminsPublicsFiche("camille")).toEqual(SEPT);
    expect(cheminsPublicsFiche("camille", ["/fr/equipe", "/x"])).toEqual([
      "/fr/equipe/camille",
      "/fr/equipe",
      "/x",
      "/sitemap/pages.xml",
      "/sitemaps/images-equipe.xml",
      "/sitemap-index.xml",
      "/llms.txt",
      "/llms-full.txt",
    ]);
    expect(cheminsPublicsFiche("camille")).not.toContain("/sitemap.xml");
  });
});
