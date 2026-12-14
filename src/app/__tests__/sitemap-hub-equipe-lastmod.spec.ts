/** Le lastmod du hub /fr/equipe suit la fiche la plus récemment modifiée (jamais dans le futur). */
import { describe, expect, it, vi } from "vitest";

const { lire } = vi.hoisted(() => ({ lire: vi.fn() }));
vi.mock("@/lib/equipe/collaborateurs", async (orig) => ({
  ...(await orig<typeof import("@/lib/equipe/collaborateurs")>()),
  listPublishedMembers: vi.fn(async () => []),
}));
vi.mock("@/lib/equipe/hub", async (orig) => ({
  ...(await orig<typeof import("@/lib/equipe/hub")>()),
  fichesSitemapEquipe: lire,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    category: { findMany: vi.fn(async () => []) },
    knowledgeEntry: { findMany: vi.fn(async () => []), count: vi.fn(async () => 0) },
  },
}));

import sitemap from "@/app/sitemap";
import { HUB_DATE_MAJ } from "@/content/equipe/hub";

const dateHub = (plan: Awaited<ReturnType<typeof sitemap>>) => {
  const e = plan.find((x) => new URL(x.url).pathname === "/fr/equipe")!;
  return new Date(e.lastModified as string | Date).toISOString().slice(0, 10);
};

describe("lastmod de /fr/equipe", () => {
  it("avance avec la fiche indexable la plus récente", async () => {
    lire.mockReturnValue([
      { slug: "camille-lyon", lastModified: new Date("2026-12-06T10:00:00Z") },
    ]);
    expect(dateHub(await sitemap({ id: Promise.resolve("pages") }))).toBe("2026-12-06");
  });
  it("sans fiche : date éditoriale du hub", async () => {
    lire.mockReturnValue([]);
    expect(dateHub(await sitemap({ id: Promise.resolve("pages") }))).toBe(HUB_DATE_MAJ);
  });
  it("liste la fiche publiée de Gaëlle dans le plan des pages", async () => {
    lire.mockReturnValue([
      { slug: "gaelle-nantes", lastModified: new Date("2026-12-06T10:00:00Z") },
    ]);
    const plan = await sitemap({ id: Promise.resolve("pages") });
    expect(plan.map((x) => new URL(x.url).pathname)).toContain("/fr/equipe/gaelle-nantes");
  });
});
