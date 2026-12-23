import { afterEach, describe, expect, it, vi } from "vitest";
import { bingWmtGetUserSites, etatVerificationBing } from "../bing-verification";

const SITE = "https://axion-ia.com";

function repondre(corps: unknown, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(corps), { status })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("bingWmtGetUserSites", () => {
  it("sans clé : null, aucun appel", async () => {
    vi.stubEnv("BING_WMT_API_KEY", "");
    const appel = vi.fn();
    vi.stubGlobal("fetch", appel);
    expect(await bingWmtGetUserSites()).toBeNull();
    expect(appel).not.toHaveBeenCalled();
  });

  it("lit les sites et leur vérification (GET GetUserSites)", async () => {
    vi.stubEnv("BING_WMT_API_KEY", "cle-de-test");
    repondre({ d: [{ Url: `${SITE}/`, IsVerified: true }, { IsVerified: true }] });
    expect(await bingWmtGetUserSites()).toEqual([{ url: `${SITE}/`, verifie: true }]);
    const [url, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/GetUserSites?apikey=");
    expect(init.method).toBe("GET");
  });

  it("erreur HTTP ou forme inconnue : null", async () => {
    vi.stubEnv("BING_WMT_API_KEY", "cle-de-test");
    vi.spyOn(console, "error").mockImplementation(() => {});
    repondre({}, 500);
    expect(await bingWmtGetUserSites()).toBeNull();
    repondre({ d: "?" });
    expect(await bingWmtGetUserSites()).toBeNull();
  });
});

describe("etatVerificationBing", () => {
  it("site vérifié chez Bing : en règle (www et barre finale ignorés)", () => {
    const e = etatVerificationBing([{ url: "http://www.axion-ia.com/", verifie: true }], SITE);
    expect(e.ok).toBe(true);
    expect(e.nonLu).toBe(false);
  });

  it("site non vérifié ou absent du compte : à configurer", () => {
    for (const sites of [
      [{ url: `${SITE}/`, verifie: false }],
      [{ url: "https://autre.example/", verifie: true }],
      [],
    ]) {
      const e = etatVerificationBing(sites, SITE);
      expect(e.ok).toBe(false);
      expect(e.nonLu).toBe(false);
    }
  });

  it("lecture impossible : « non lu », jamais un faux rouge", () => {
    const e = etatVerificationBing(null, SITE);
    expect(e.ok).toBe(false);
    expect(e.nonLu).toBe(true);
  });
});
