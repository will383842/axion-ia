import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { gscLireSitemap, gscListerSitemaps } from "../gsc-client";

const reponse = (status: number, corps: unknown) =>
  ({ ok: status < 300, status, json: async () => corps, text: async () => "" }) as Response;

describe("lecture des sitemaps GSC", () => {
  beforeEach(() => {
    vi.stubEnv("GSC_PROPERTY_URL", "sc-domain:axion-ia.com");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("identifiants absents : état dédié, aucun appel", async () => {
    const f = vi.fn();
    const r = await gscListerSitemaps({ fetchImpl: f as never });
    expect(r.etat).toBe("identifiants_absents");
    expect(f).not.toHaveBeenCalled();
  });

  it("normalise les compteurs (chaînes → nombres, absent → null)", async () => {
    vi.stubEnv("GSC_OAUTH_CLIENT_ID", "i");
    vi.stubEnv("GSC_OAUTH_CLIENT_SECRET", "s");
    vi.stubEnv("GSC_OAUTH_REFRESH_TOKEN", "r");
    const f = vi.fn(async (u: string) =>
      u.includes("oauth2")
        ? reponse(200, { access_token: "t", expires_in: 3600 })
        : reponse(200, {
            sitemap: [
              {
                path: "https://axion-ia.com/sitemap-index.xml",
                errors: "2",
                warnings: "0",
                isSitemapsIndex: true,
                contents: [{ type: "web", submitted: "100" }],
              },
            ],
          }),
    );
    const r = await gscListerSitemaps({ fetchImpl: f as never });
    expect(r.etat).toBe("ok");
    expect(r.sitemaps?.[0]).toMatchObject({
      erreurs: 2,
      avertissements: 0,
      estIndex: true,
      contenus: [{ type: "web", soumises: 100, indexees: null }],
    });
    const un = await gscLireSitemap("https://axion-ia.com/sitemap-index.xml", {
      fetchImpl: (async (u: string) =>
        u.includes("oauth2")
          ? reponse(200, { access_token: "t2", expires_in: 3600 })
          : reponse(200, { path: "https://axion-ia.com/sitemap-index.xml", errors: "1" })) as never,
    });
    expect(un.etat).toBe("ok");
    expect(un.sitemap?.erreurs).toBe(1);
  });
});
