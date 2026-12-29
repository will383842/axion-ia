import { describe, expect, it, vi } from "vitest";

const recherche = vi.hoisted(() => vi.fn(async () => ({ hits: [], total: 0 })));
vi.mock("@/lib/knowledge/search-fts", () => ({ searchKnowledge: recherche }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRawUnsafe: vi.fn(async () => []),
    articleTranslation: { findMany: vi.fn(async () => []) },
  },
}));

import { searchSite } from "./site-search";

describe("recherche du site", () => {
  it("fiches obsolètes exclues (leur page répond 404)", async () => {
    await searchSite({ query: "audit", locale: "fr" });
    expect(recherche).toHaveBeenCalledWith(expect.objectContaining({ statuts: ["published"] }));
  });
});
