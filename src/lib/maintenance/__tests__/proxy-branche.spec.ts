// @vitest-environment node

/**
 * R16 : le mode maintenance BRANCHÉ dans `src/proxy.ts`, proxy réellement exécuté (seuls next-auth
 * et le routage next-intl sont remplacés, comme dans `le-proxy-execute-ne-pose-pas-axion-utm`).
 * Éteint : même réponse que le proxy SANS le branchement, en-tête par en-tête.
 */
import { unstable_doesMiddlewareMatch as proxyConcerne } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
      const res = NextResponse.next();
      res.headers.append("set-cookie", "NEXT_LOCALE=fr; Path=/");
      return res;
    },
  };
});

const CONSOLE = "console-factice";
const DEMANDES: ReadonlyArray<[string, string]> = [
  ["GET", "/"],
  ["GET", "/fr"],
  ["HEAD", "/fr"],
  ["GET", "/fr/audit"],
  ["POST", "/fr/contact"],
  ["GET", "/en/about"],
  ["GET", "/audit"],
  ["GET", "/fr/%E9"],
  ["GET", "/fr/portail/mon-espace"],
  ["GET", "/fr/espace-formateur"],
  ["GET", `/fr/${CONSOLE}`],
  ["GET", `/fr/${CONSOLE}/login`],
  ["GET", "/apporteur/dossier/x/voir-en-tant-que"],
];

async function appeler(methode: string, chemin: string): Promise<Response> {
  const { default: proxy } = await import("@/proxy");
  const res = await proxy(
    new NextRequest(`https://axion-ia.com${chemin}`, { method: methode }),
    {} as never,
  );
  return res as Response;
}

/** Tout ce que voit le client ; seuls les jetons tirés au hasard (nonce CSP) sont neutralisés. */
async function photo(methode: string, chemin: string): Promise<unknown> {
  const res = await appeler(methode, chemin);
  const nonce = res.headers.get("x-nonce");
  const net = (v: string) => (nonce ? v.replaceAll(nonce, "NONCE") : v);
  return {
    statut: res.status,
    entetes: [...res.headers].map(([k, v]) => [k, net(v)]),
    corps: await res.text(),
  };
}

function regler(maintenance: string | undefined): void {
  // Horloge figée : l'attestation de « Voir en tant que » porte l'heure.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T12:00:00Z") });
  vi.stubEnv("ADMIN_URL_PREFIX", CONSOLE);
  vi.stubEnv("MAINTENANCE_SITE", maintenance);
}

// Le proxy lit la liste des articles retirés : jamais d'appel réseau depuis les tests.
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("")),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.doUnmock("@/lib/maintenance/reponse");
  vi.resetModules();
});

describe("proxy() et le mode maintenance", () => {
  it.each(["/fr", "/", "/fr/audit", "/en/about", "/audit"])("allumé, %s : 503", async (chemin) => {
    regler("true");
    const res = await appeler("GET", chemin);
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBe("600");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(await res.text()).toContain("maintenance");
  });

  it("allumé, la console répond exactement comme éteint", async () => {
    for (const chemin of [`/fr/${CONSOLE}`, `/fr/${CONSOLE}/login`]) {
      regler("true");
      const allume = await photo("GET", chemin);
      regler(undefined);
      expect(allume).toEqual(await photo("GET", chemin));
      expect(allume).not.toMatchObject({ statut: 503 });
    }
  });

  it("santé, connexion, webhooks, tâches internes et robots.txt ne passent jamais par le proxy", async () => {
    const { config } = await import("@/proxy");
    for (const url of [
      "/api/healthz",
      "/api/auth/session",
      "/api/calendly/webhook",
      "/api/docuseal/webhook",
      "/api/zeptomail/webhook",
      "/api/internal/revalidate",
      "/api/internal/deploy-notify",
      "/api/unsubscribe",
      "/robots.txt",
    ])
      expect(proxyConcerne({ config, url, nextConfig: {} }), url).toBe(false);
    expect(proxyConcerne({ config, url: "/fr", nextConfig: {} })).toBe(true);
  });

  it.each([undefined, "", "false", "1", "TRUE"])(
    "interrupteur « %s » : proxy inchangé sur toutes les demandes",
    async (valeur) => {
      regler(valeur);
      const avec = [];
      for (const [m, c] of DEMANDES) avec.push(await photo(m, c));

      vi.resetModules();
      vi.doMock("@/lib/maintenance/reponse", () => ({ reponseMaintenance: () => null }));
      const sans = [];
      for (const [m, c] of DEMANDES) sans.push(await photo(m, c));

      expect(avec).toEqual(sans);
      expect(avec).not.toContainEqual(expect.objectContaining({ statut: 503 }));
    },
  );
});
