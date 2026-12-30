import { describe, expect, it, vi } from "vitest";

const recherche = vi.hoisted(() => vi.fn(async () => ({ hits: [], total: 0 })));
vi.mock("@/lib/knowledge/search-fts", () => ({ searchKnowledge: recherche }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));

import { GET } from "./route";

describe("API de recherche des fiches", () => {
  it("fiches obsolètes exclues (leur page répond 404)", async () => {
    await GET(new Request("http://x/api/internal/kb/search?q=audit"));
    expect(recherche).toHaveBeenCalledWith(expect.objectContaining({ statuts: ["published"] }));
  });
});
