import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gscSearchAnalytics } from "../gsc-client";

const reponse = (corps: unknown) => new Response(JSON.stringify(corps), { status: 200 });

beforeEach(() => {
  for (const k of ["PROPERTY_URL", "OAUTH_CLIENT_ID", "OAUTH_CLIENT_SECRET", "OAUTH_REFRESH_TOKEN"])
    vi.stubEnv(`GSC_${k}`, "x");
});
afterEach(() => vi.unstubAllEnvs());

describe("Search Analytics horaire (P-gsc-4)", () => {
  it("envoie dimension `hour` et `hourly_all`, lit `first_incomplete_hour`", async () => {
    const appels: string[] = [];
    const fetchImpl = vi.fn(async (url: unknown, init?: { body?: unknown }) => {
      if (String(url).includes("token")) return reponse({ access_token: "t", expires_in: 3600 });
      appels.push(String(init?.body));
      return reponse({
        rows: [{ keys: ["2026-12-22T10:00:00-08:00"], clicks: 1, impressions: 2 }],
        metadata: { first_incomplete_hour: "2026-12-22T10:00:00-08:00" },
      });
    });
    const r = await gscSearchAnalytics(
      {
        startDate: "2026-12-20",
        endDate: "2026-12-22",
        dimensions: ["hour"],
        dataState: "hourly_all",
      },
      { fetchImpl: fetchImpl as unknown as typeof fetch },
    );
    expect(r.etat).toBe("ok");
    expect(r.premiereHeureIncomplete).toBe("2026-12-22T10:00:00-08:00");
    expect(JSON.parse(appels[0]!)).toMatchObject({
      dimensions: ["hour"],
      dataState: "hourly_all",
    });
  });
});
