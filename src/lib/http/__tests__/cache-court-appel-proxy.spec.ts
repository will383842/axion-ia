// @vitest-environment node

/**
 * Le cache court BRANCHÉ dans `src/proxy.ts`, proxy réellement exécuté (seuls next-auth et le
 * routage next-intl sont remplacés). Éteint : même réponse que SANS le branchement.
 */
import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reglage = vi.hoisted(() => ({ statut: 200, location: "", cookie: "NEXT_LOCALE" }));

vi.mock("next-auth", () => ({
  default: () => ({
    auth: (handler: (r: unknown) => unknown) => async (r: NextRequest) =>
      handler(Object.assign(r, { auth: null })),
  }),
}));
vi.mock("next-intl/middleware", async () => {
  const { NextResponse } = await import("next/server");
  return {
    default: () => () => {
      const res = new NextResponse(null, { status: reglage.statut });
      if (reglage.location) res.headers.set("location", reglage.location);
      // Comme next-intl : pose `Set-Cookie` ET la copie interne `x-middleware-set-cookie`.
      res.cookies.set(reglage.cookie, "fr");
      return res;
    },
  };
});

async function appeler(chemin = "/fr/appel", entetes: Record<string, string> = {}) {
  const { default: proxy } = await import("@/proxy");
  const req = new NextRequest(`https://axion-ia.com${chemin}`, {
    headers: { accept: "text/html", ...entetes },
  });
  return (await proxy(req, {} as never)) as NextResponse;
}

async function photo(chemin?: string, entetes?: Record<string, string>) {
  const res = await appeler(chemin, entetes);
  const nonce = res.headers.get("x-nonce");
  return {
    statut: res.status,
    entetes: [...res.headers].map(([k, v]) => [k, nonce ? v.replaceAll(nonce, "NONCE") : v]),
  };
}

beforeEach(() => {
  reglage.statut = 200;
  reglage.location = "";
  reglage.cookie = "NEXT_LOCALE";
  // Le proxy lit la liste des articles retirés : jamais d'appel réseau depuis les tests.
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("")),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.doUnmock("@/lib/http/cache-court-appel");
  vi.resetModules();
});

describe("proxy() et le cache court de /fr/appel", () => {
  it.each([undefined, "1", "TRUE"])("drapeau %j : réponse strictement inchangée", async (v) => {
    vi.stubEnv("APPEL_CACHE_COURT", v);
    const avec = await photo();
    vi.resetModules();
    vi.doMock("@/lib/http/cache-court-appel", () => ({
      CACHE_COURT_APPEL: "jamais",
      peutRecevoirLeCacheCourtAppel: () => false,
    }));
    expect(avec).toEqual(await photo());
    expect(new Map(avec.entetes as [string, string][]).has("cache-control")).toBe(false);
  });

  it("allumé : Cache-Control public 60 s et plus aucun cookie, ni sa copie interne", async () => {
    vi.stubEnv("APPEL_CACHE_COURT", "true");
    const res = await appeler();
    expect(res.headers.get("cache-control")).toBe("public, max-age=0, s-maxage=60");
    expect(res.headers.has("set-cookie")).toBe(false);
    expect(res.headers.has("x-middleware-set-cookie")).toBe(false);
  });

  it("allumé, requête écartée (paramètre) : rien ne change", async () => {
    vi.stubEnv("APPEL_CACHE_COURT", "true");
    const res = await appeler("/fr/appel?depuis=x");
    expect(res.headers.has("cache-control")).toBe(false);
    expect(res.headers.has("x-middleware-set-cookie")).toBe(true);
  });

  it.each([404, 410, 500, 503])("allumé, statut %i : pas de cache", async (statut) => {
    vi.stubEnv("APPEL_CACHE_COURT", "true");
    reglage.statut = statut;
    expect((await appeler()).headers.has("cache-control")).toBe(false);
  });

  it.each([200, 307])("allumé, réponse %i avec `Location` : pas de cache", async (statut) => {
    vi.stubEnv("APPEL_CACHE_COURT", "true");
    reglage.statut = statut;
    reglage.location = "https://axion-ia.com/fr/autre";
    expect((await appeler()).headers.has("cache-control")).toBe(false);
  });

  it("allumé : même un cookie de session posé par la réponse ne part pas avec la copie", async () => {
    vi.stubEnv("APPEL_CACHE_COURT", "true");
    reglage.cookie = "authjs.session-token";
    expect((await appeler()).headers.has("set-cookie")).toBe(false);
  });
});
