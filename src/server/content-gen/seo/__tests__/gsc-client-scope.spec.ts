// P-gsc-2 : périmètre `scope` de Search Analytics (IA générative). Absent = corps inchangé.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gscSearchAnalytics } from "../gsc-client";

const CLES = [
  "GSC_PROPERTY_URL",
  "GSC_OAUTH_CLIENT_ID",
  "GSC_OAUTH_CLIENT_SECRET",
  "GSC_OAUTH_REFRESH_TOKEN",
];
beforeEach(() => {
  for (const c of CLES) vi.stubEnv(c, c === "GSC_PROPERTY_URL" ? "sc-domain:exemple.fr" : "x");
});
afterEach(() => vi.unstubAllEnvs());

const P = { startDate: "2026-12-01", endDate: "2026-12-02", dimensions: ["date"] as const };

function reseau(reponse: () => Response) {
  const corps: string[] = [];
  const fetchImpl = vi.fn(async (u: string | URL | Request, init?: RequestInit) => {
    if (String(u).includes("searchAnalytics")) {
      corps.push(String(init?.body));
      return reponse();
    }
    return Response.json({ access_token: "a", expires_in: 3600 });
  }) as unknown as typeof fetch;
  return { fetchImpl, corps };
}

describe("gscSearchAnalytics : scope", () => {
  it("absent : corps strictement identique à avant", async () => {
    const r = reseau(() => Response.json({ rows: [] }));
    await gscSearchAnalytics(P, { fetchImpl: r.fetchImpl });
    expect(r.corps).toEqual([
      '{"startDate":"2026-12-01","endDate":"2026-12-02","dimensions":["date"],"type":"web","rowLimit":25000,"startRow":0}',
    ]);
  });
  it("présent : envoyé tel quel", async () => {
    const r = reseau(() => Response.json({ rows: [] }));
    await gscSearchAnalytics({ ...P, scope: "GENERATIVE_AI" }, { fetchImpl: r.fetchImpl });
    expect(JSON.parse(r.corps[0]!)).toMatchObject({ scope: "GENERATIVE_AI" });
  });
  it("400 avec scope : le code HTTP est rendu ; sans scope, résultat inchangé", async () => {
    const r = reseau(() => new Response("{}", { status: 400 }));
    const avec = await gscSearchAnalytics(
      { ...P, scope: "GENERATIVE_AI" },
      { fetchImpl: r.fetchImpl },
    );
    expect(avec).toMatchObject({ etat: "erreur", statut: 400 });
    const sans = await gscSearchAnalytics(P, { fetchImpl: r.fetchImpl });
    expect(sans).not.toHaveProperty("statut");
    expect(r.corps).toHaveLength(2); // aucun réessai
  });
});
