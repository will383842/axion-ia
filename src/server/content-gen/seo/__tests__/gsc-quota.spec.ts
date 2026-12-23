import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gscSearchAnalytics } from "../gsc-client";
import {
  alerterQuotaGsc,
  avecTacheGsc,
  bilanQuotaGsc,
  noterAppelGsc,
  reinitialiserQuotaGsc,
} from "../gsc-quota";

const T0 = Date.parse("2030-01-01T10:00:00Z");
const MIN = 60_000;

beforeEach(() => {
  reinitialiserQuotaGsc();
  vi.stubEnv("SEO_GSC_QUOTA_ENABLED", "true");
  vi.stubEnv("GSC_PROPERTY_URL", "sc-domain:exemple.test");
  vi.stubEnv("GSC_OAUTH_CLIENT_ID", "fictif");
  vi.stubEnv("GSC_OAUTH_CLIENT_SECRET", "fictif");
  vi.stubEnv("GSC_OAUTH_REFRESH_TOKEN", "fictif");
});
afterEach(() => vi.unstubAllEnvs());

const periode = { startDate: "2030-01-01", endDate: "2030-01-01", dimensions: ["date"] } as const;
const fetch429 = () =>
  vi.fn(async (url: unknown) =>
    String(url).includes("token")
      ? new Response(JSON.stringify({ access_token: "a", expires_in: 3600 }))
      : new Response(null, { status: 429 }),
  );
const appelsGsc = (f: ReturnType<typeof fetch429>) =>
  f.mock.calls.filter((c) => String(c[0]).includes("searchAnalytics")).length;

describe("compteur de quota Search Analytics (P-gsc-4)", () => {
  it("3 refus 429 en 10 min : alerte, et les appels suivants sont reportés", async () => {
    const fetchImpl = fetch429();
    const deps = { fetchImpl: fetchImpl as never, attendre: async () => {} };
    const r = await avecTacheGsc("gsc-horaire", () => gscSearchAnalytics({ ...periode }, deps));
    expect(r.etat).toBe("quota");
    expect(appelsGsc(fetchImpl)).toBe(3);
    const r2 = await gscSearchAnalytics({ ...periode }, deps);
    expect(r2.message).toContain("Reporté");
    expect(appelsGsc(fetchImpl)).toBe(3);
    const alerter = vi.fn().mockResolvedValue(true);
    await alerterQuotaGsc({ alerter });
    expect(alerter).toHaveBeenCalledTimes(1);
    expect(alerter.mock.calls[0]![0].detail).toContain("gsc-horaire : 3");
  });
  it("80 % du plafond des 10 minutes : alerte ; en dessous : rien", () => {
    vi.stubEnv("SEO_GSC_QUOTA_10MIN", "10");
    for (let i = 0; i < 7; i++) noterAppelGsc(200, T0);
    expect(bilanQuotaGsc(T0).alerte).toBeNull();
    noterAppelGsc(200, T0);
    expect(bilanQuotaGsc(T0).alerte).toBe("80pct");
    expect(bilanQuotaGsc(T0 + 11 * MIN)).toMatchObject({ appels: 0, alerte: null });
  });
  it("drapeau éteint : rien n'est compté, les 429 sont réessayés comme avant", async () => {
    vi.stubEnv("SEO_GSC_QUOTA_ENABLED", "");
    const fetchImpl = fetch429();
    await gscSearchAnalytics(
      { ...periode },
      { fetchImpl: fetchImpl as never, attendre: async () => {} },
    );
    expect(appelsGsc(fetchImpl)).toBe(4);
    expect(bilanQuotaGsc(Date.now()).appels).toBe(0);
  });
});
