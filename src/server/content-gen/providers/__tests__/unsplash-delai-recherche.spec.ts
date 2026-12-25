/**
 * F131 — la recherche Unsplash est bornée à 10 s ; un dépassement suit le chemin d'échec existant
 * (ProviderError « timeout », reprenable) au lieu de suspendre la génération.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/redis", () => ({
  redis: { zremrangebyscore: async () => 0, zrange: async () => [], zadd: async () => 1 },
}));
vi.mock("../../lib/config-reader", () => ({
  readProviderConfig: async () => ({ enabled: true, model: "m" }),
}));
// Un seul essai : on teste le délai, pas les attentes du retry.
vi.mock("../../lib/retry", () => ({ withRetry: <T>(fn: () => Promise<T>) => fn() }));

import { findQualityUnsplashPhoto, DELAI_RECHERCHE_UNSPLASH_MS } from "../unsplash";
import { ProviderError } from "../IProvider";

const requete = { jobId: "j", query: "ai office", terms: [], accept: async () => true };

beforeEach(() => {
  process.env.UNSPLASH_ACCESS_KEY = "cle-test";
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.UNSPLASH_ACCESS_KEY;
});

describe("recherche Unsplash : délai maximal", () => {
  it("le délai est de 10 s et un signal d'annulation est transmis à fetch", async () => {
    const fetchMock = vi.fn(async (_u: string, init?: RequestInit) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const timeout = vi.spyOn(AbortSignal, "timeout");
    await findQualityUnsplashPhoto(requete);
    expect(DELAI_RECHERCHE_UNSPLASH_MS).toBe(10_000);
    expect(timeout).toHaveBeenCalledWith(10_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("dépassement : ProviderError « timeout » reprenable (chemin d'échec existant)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("The operation timed out.", "TimeoutError");
      }),
    );
    const err = await findQualityUnsplashPhoto(requete).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ProviderError);
    expect(err).toMatchObject({ code: "timeout", retryable: true, provider: "unsplash" });
  });
});
