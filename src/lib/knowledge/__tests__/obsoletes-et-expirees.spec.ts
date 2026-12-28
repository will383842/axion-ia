/**
 * Fiches obsolètes : absentes de la recherche du site et de l'API (leur page répond 404).
 * Fiches expirées : absentes de toute lecture publique.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  findMany: vi.fn(),
  search: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRawUnsafe: (...a: unknown[]) => bd.queryRaw(...a),
    knowledgeEntry: { findMany: bd.findMany },
    articleTranslation: { findMany: vi.fn(async () => []) },
  },
}));

import { publicEntryFilter } from "../public-fetch";
import { searchKnowledge } from "../search-fts";
import { searchKnowledgeVector } from "../search-vector";
import { listPublicEntriesForFeed } from "@/server/exporters/knowledge-rss";
import { listKnowledgeSitemapEntries } from "@/server/exporters/knowledge-sitemap";

const MAINTENANT = new Date("2026-12-28T12:00:00Z");
const NON_EXPIREE = { OR: [{ expiresAt: null }, { expiresAt: { gt: MAINTENANT } }] };
const SQL_NON_EXPIREE = "(ke.expires_at IS NULL OR ke.expires_at > NOW())";

beforeEach(() => {
  vi.useFakeTimers({ now: MAINTENANT });
  vi.stubEnv("DATABASE_URL", "postgresql://app:app@db:5432/app");
  bd.queryRaw.mockReset().mockResolvedValue([]);
  bd.findMany.mockReset().mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("fiches expirées", () => {
  it("filtre public partagé (pages, lecteurs, « Mes ressources », liens)", () => {
    expect(publicEntryFilter(MAINTENANT).AND).toContainEqual(NON_EXPIREE);
  });

  it("recherche par mots (résultats et total) et par vecteurs", async () => {
    await searchKnowledge({ query: "audit", locale: "fr" });
    await searchKnowledgeVector({ queryEmbedding: [0.1], locale: "fr" });
    expect(bd.queryRaw).toHaveBeenCalledTimes(3);
    for (const [sql] of bd.queryRaw.mock.calls) expect(String(sql)).toContain(SQL_NON_EXPIREE);
  });

  it("plan du site et flux", async () => {
    await listKnowledgeSitemapEntries();
    await listPublicEntriesForFeed("fr");
    expect(bd.findMany).toHaveBeenCalledTimes(2);
    for (const [args] of bd.findMany.mock.calls) {
      expect(args.where.AND).toContainEqual(NON_EXPIREE);
    }
  });
});
