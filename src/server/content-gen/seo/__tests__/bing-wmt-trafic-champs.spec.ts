import { afterEach, describe, expect, it, vi } from "vitest";
import { bingWmtGetRankAndTrafficStats } from "../bing-wmt-client";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("trafic Bing : un champ absent n'est jamais un zéro", () => {
  it("écarte les lignes sans clics ou sans impressions numériques", async () => {
    vi.stubEnv("BING_WMT_API_KEY", "cle-factice");
    const d = [
      { Date: "/Date(1760000000000)/", AutreNom: 3 },
      { Date: "/Date(1760086400000)/", Clicks: 0, Impressions: 2 },
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ d }))),
    );
    expect(await bingWmtGetRankAndTrafficStats()).toEqual([
      { date: new Date(1760086400000), clics: 0, impressions: 2 },
    ]);
  });
});
