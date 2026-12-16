/** P-gsc-5 : dimension `brandedClassification` ; refus local avec un filtre de requête. Aucun réseau. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ORIG_ENV = { ...process.env };
beforeEach(() => {
  vi.resetModules();
  process.env = { ...ORIG_ENV };
  process.env["GSC_PROPERTY_URL"] = "sc-domain:exemple.test";
  process.env["GSC_OAUTH_CLIENT_ID"] = "id-factice";
  process.env["GSC_OAUTH_CLIENT_SECRET"] = "secret-factice";
  process.env["GSC_OAUTH_REFRESH_TOKEN"] = "refresh-factice";
});
afterEach(() => {
  process.env = ORIG_ENV;
});

const rep = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => null },
  json: async () => body,
  text: async () => JSON.stringify(body),
});
const JETON = rep(200, { access_token: "AT", expires_in: 3600 });
const P = { startDate: "2026-11-01", endDate: "2026-11-28" };

describe("gscSearchAnalytics : brandedClassification", () => {
  it("refuse en local la dimension combinée à un filtre de requête (aucun appel)", async () => {
    const { gscSearchAnalytics } = await import("../gsc-client");
    const f = vi.fn();
    const r = await gscSearchAnalytics(
      { ...P, dimensions: ["date", "brandedClassification"], requeteEquals: "exemple" },
      { fetchImpl: f as unknown as typeof fetch },
    );
    expect(r.etat).toBe("erreur");
    expect(f).not.toHaveBeenCalled();
  });

  it("refuse le filtre de classification combiné à un filtre de requête", async () => {
    const { gscSearchAnalytics } = await import("../gsc-client");
    const f = vi.fn();
    const r = await gscSearchAnalytics(
      { ...P, dimensions: ["date"], classificationEquals: "BRANDED", requeteEquals: "x" },
      { fetchImpl: f as unknown as typeof fetch },
    );
    expect(r.etat).toBe("erreur");
    expect(f).not.toHaveBeenCalled();
  });

  it("envoie la dimension, et le filtre avec l'opérateur equals seul", async () => {
    const { gscSearchAnalytics } = await import("../gsc-client");
    const f = vi
      .fn()
      .mockResolvedValueOnce(JETON)
      .mockResolvedValueOnce(rep(200, { rows: [] }));
    const r = await gscSearchAnalytics(
      { ...P, dimensions: ["date", "brandedClassification"], classificationEquals: "NON_BRANDED" },
      { fetchImpl: f as unknown as typeof fetch },
    );
    expect(r.etat).toBe("ok");
    const corps = JSON.parse(f.mock.calls[1]![1].body);
    expect(corps.dimensions).toEqual(["date", "brandedClassification"]);
    expect(corps.dimensionFilterGroups[0].filters).toEqual([
      { dimension: "brandedClassification", operator: "equals", expression: "NON_BRANDED" },
    ]);
  });
});
