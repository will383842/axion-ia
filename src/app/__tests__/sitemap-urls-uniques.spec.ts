/** Lot 4 : aucune URL en double dans `pages.xml` (`/fr/equipe/williams` sortait deux fois). */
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
  it("un hub dont l'adresse est celle de la fiche fondateur ne la double pas", async () => {
    hubs.mockResolvedValue([
      { hubSlug: "williams", derniereMaj: new Date("2026-12-06T10:00:00Z") },
    ]);
    // La vraie cause du doublon : la fiche publiée de Williams, indexable, sort aussi dans le plan.
    membres.mockResolvedValue([indexable({ slug: "williams", category: "fondateur" as never })]);
    const urls = (await sitemap({ id: Promise.resolve("pages") })).map((e) => e.url);
    expect(urls.filter((u) => u.endsWith("/fr/equipe/williams"))).toHaveLength(1);
    expect(new Set(urls).size).toBe(urls.length);
  });
});
