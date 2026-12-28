import { describe, expect, it, vi } from "vitest";

const recherche = vi.hoisted(() => vi.fn(async () => ({ hits: [], total: 0 })));
vi.mock("@/lib/knowledge/search-fts", () => ({ searchKnowledge: recherche }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRawUnsafe: vi.fn(async () => []),
    articleTranslation: { findMany: vi.fn(async () => []) },
  },
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));

import { searchSite } from "./site-search";
import { GET } from "@/app/api/internal/kb/search/route";

describe("fiches obsolètes : hors de la recherche (leur page répond 404)", () => {
  it("recherche du site", async () => {
    recherche.mockClear();
    await searchSite({ query: "audit", locale: "fr" });
    expect(recherche).toHaveBeenCalledWith(expect.objectContaining({ statuts: ["published"] }));
  });

  it("API de recherche", async () => {
    recherche.mockClear();
    await GET(new Request("http://x/api/internal/kb/search?q=audit"));
    expect(recherche).toHaveBeenCalledWith(expect.objectContaining({ statuts: ["published"] }));
  });
});
