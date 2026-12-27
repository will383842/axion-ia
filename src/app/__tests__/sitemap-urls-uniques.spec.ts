/** Lot 4 : aucune URL en double dans `pages.xml`. */
import { describe, expect, it, vi } from "vitest";

const { hubs, membres } = vi.hoisted(() => ({ hubs: vi.fn(), membres: vi.fn() }));
vi.mock("@/lib/equipe/hubs-type-lecture", () => ({ lireHubsIndexables: hubs }));
vi.mock("@/lib/equipe/collaborateurs", async (orig) => ({
  ...(await orig<typeof import("@/lib/equipe/collaborateurs")>()),
  listPublishedMembers: membres,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    category: { findMany: vi.fn(async () => []) },
    knowledgeEntry: { findMany: vi.fn(async () => []), count: vi.fn(async () => 0) },
  },
}));

import { indexable } from "@/lib/equipe/__fixtures__/hub-type";
import sitemap from "@/app/sitemap";

describe("pages.xml : URL uniques", () => {
  it("un hub cité deux fois ne sort qu'une fois ; la fiche publiée n'y ajoute rien", async () => {
    hubs.mockResolvedValue([
      { hubSlug: "developpeurs", derniereMaj: new Date("2026-12-06T10:00:00Z") },
      { hubSlug: "developpeurs", derniereMaj: new Date("2026-12-06T10:00:00Z") },
    ]);
    // Les fiches publiées sont dans `sitemaps/equipe.xml`, pas ici.
    membres.mockResolvedValue([indexable({ slug: "williams", category: "fondateur" as never })]);
    const urls = (await sitemap({ id: Promise.resolve("pages") })).map((e) => e.url);
    expect(urls.filter((u) => u.endsWith("/fr/equipe/developpeurs"))).toHaveLength(1);
    expect(urls.filter((u) => u.endsWith("/fr/equipe/williams"))).toHaveLength(0);
    expect(new Set(urls).size).toBe(urls.length);
  });
});
