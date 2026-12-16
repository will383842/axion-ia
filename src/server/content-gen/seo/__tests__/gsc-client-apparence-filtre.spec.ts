import { describe, expect, it, vi } from "vitest";

import { gscSearchAnalytics } from "../gsc-client";

describe("gscSearchAnalytics : filtre searchAppearance equals", () => {
  it("envoie le filtre, combiné au filtre de page", async () => {
    vi.stubEnv("GSC_OAUTH_CLIENT_ID", "id");
    vi.stubEnv("GSC_OAUTH_CLIENT_SECRET", "secret");
    vi.stubEnv("GSC_OAUTH_REFRESH_TOKEN", "refresh");
    vi.stubEnv("GSC_PROPERTY_URL", "sc-domain:exemple.invalid");
    const corps: unknown[] = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).includes("oauth2")) {
        return new Response(JSON.stringify({ access_token: "t", expires_in: 3600 }));
      }
      corps.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ rows: [] }));
    }) as unknown as typeof fetch;
    await gscSearchAnalytics(
      {
        startDate: "2026-11-01",
        endDate: "2026-11-02",
        dimensions: ["date"],
        searchAppearanceEquals: "VIDEO",
        pageEquals: "https://exemple.invalid/p",
      },
      { fetchImpl },
    );
    const c = corps[0] as { dimensions: string[]; dimensionFilterGroups: { filters: unknown[] }[] };
    expect(c.dimensions).toEqual(["date"]);
    expect(c.dimensionFilterGroups[0]!.filters).toEqual([
      { dimension: "page", operator: "equals", expression: "https://exemple.invalid/p" },
      { dimension: "searchAppearance", operator: "equals", expression: "VIDEO" },
    ]);
    vi.unstubAllEnvs();
  });
});
