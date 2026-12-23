/** P-sitemap-7 : une adresse n'est listée que dans le plan de sa famille ; aucune image d'un hôte tiers. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    category: { findMany: vi.fn(async () => []) },
    knowledgeEntry: { findMany: vi.fn(async () => []), count: vi.fn(async () => 0) },
    jobOffer: {
      findMany: vi.fn(async () => [
        {
          slug: "data-engineer",
          updatedAt: new Date("2026-12-01T10:00:00Z"),
          validThrough: null,
        },
      ]),
    },
  },
}));

import sitemap from "@/app/sitemap";
import { GET as carrieres } from "@/app/sitemap-carrieres.xml/route";

const chemins = async (id: string) =>
  (await sitemap({ id: Promise.resolve(id) })).map((e) => new URL(e.url).pathname);

describe("plans du site sans doublon", () => {
  it("pages.xml ne répète pas les adresses des plans de famille", async () => {
    const pages = await chemins("pages");
    for (const c of [
      "/fr/carrieres",
      "/fr/formations",
      "/fr/formations/secteurs",
      "/fr/formations/metiers",
      "/fr/implantations",
    ]) {
      expect(pages).not.toContain(c);
    }
  });

  it("les plans de famille les portent bien", async () => {
    const formations = await chemins("formations");
    expect(formations).toEqual(
      expect.arrayContaining([
        "/fr/formations",
        "/fr/formations/secteurs",
        "/fr/formations/metiers",
      ]),
    );
    expect(await chemins("implantations")).toContain("/fr/implantations");
    expect(await (await carrieres()).text()).toContain("/fr/carrieres</loc>");
  });

  it("plan des carrières : aucune image Unsplash", async () => {
    const xml = await (await carrieres()).text();
    expect(xml).toContain("/fr/carrieres/data-engineer</loc>");
    expect(xml).not.toContain("unsplash");
  });
});
