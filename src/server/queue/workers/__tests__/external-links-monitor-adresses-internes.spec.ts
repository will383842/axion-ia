/**
 * Contrôle mensuel des liens : HEAD, lecture partielle et robots.txt ne joignent que des
 * adresses publiques, redirections comprises.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  appels: [] as string[],
  liens: [] as Array<Record<string, unknown>>,
  ecrit: "",
}));

vi.mock("node:dns/promises", () => {
  const lookup = async (hote: string, o?: { all?: boolean }) => {
    const adresse = {
      address: hote === "interne.example" ? "10.0.0.5" : "93.184.216.34",
      family: 4,
    };
    return o?.all ? [adresse] : adresse;
  };
  return { lookup, default: { lookup } };
});
vi.mock("node:fs", async (importOriginal) => {
  const reel = await importOriginal<typeof import("node:fs")>();
  const writeFileSync = (_chemin: string, contenu: string) => {
    h.ecrit = contenu;
  };
  return { ...reel, writeFileSync, default: { ...reel, writeFileSync } };
});
vi.mock("@/data/external-links/master", () => ({ ALL_EXTERNAL_LINKS: h.liens }));
vi.mock("@/lib/prisma", () => ({ prisma: { contentGenConfig: { upsert: vi.fn() } } }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/server/content-gen/links/extraits-sources", () => ({
  rafraichirExtraits: vi.fn(),
  sourcesAvecExtraitActif: () => false,
}));

import { runExternalLinksMonitor } from "../external-links-monitor-worker";

const REDIRECTIONS: Record<string, string> = {
  "https://public.example/vers-interne": "http://interne.example/x",
  "https://robots.example/robots.txt": "http://interne.example/robots.txt",
};

async function fauxFetch(url: string, init?: RequestInit): Promise<Response> {
  h.appels.push(url);
  const cible = REDIRECTIONS[url];
  if (cible) {
    if ((init?.redirect ?? "follow") === "follow") return fauxFetch(cible, init);
    return new Response(null, { status: 302, headers: { location: cible } });
  }
  return new Response('<script type="application/ld+json"></script>', { status: 200 });
}

function lien(id: string, url: string) {
  return { id, url, paywall: false, indexable: true, isCompetitor: false };
}

beforeEach(() => {
  h.appels.length = 0;
  h.liens.length = 0;
  h.ecrit = "";
  vi.stubGlobal("fetch", vi.fn(fauxFetch));
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const appelsInternes = () => h.appels.filter((u) => u.includes("interne.example/"));

describe("external-links-monitor : adresses internes", () => {
  it("n'appelle pas un lien interne, ni directement ni par redirection", async () => {
    h.liens.push(
      lien("a", "http://interne.example/x"),
      lien("b", "https://public.example/vers-interne"),
    );
    const stats = await runExternalLinksMonitor();
    expect(appelsInternes()).toEqual([]);
    expect(stats.broken).toBe(2);
  });

  it("ne suit pas un robots.txt redirigé vers l'interne", async () => {
    h.liens.push(lien("c", "https://robots.example/page"));
    await runExternalLinksMonitor();
    expect(h.appels).toContain("https://robots.example/robots.txt");
    expect(appelsInternes()).toEqual([]);
  });

  it("garde le résultat d'un lien public", async () => {
    h.liens.push(lien("d", "https://public.example/page"));
    const stats = await runExternalLinksMonitor();
    expect(stats.active).toBe(1);
    expect(stats.hasSchemaOrg).toBe(1);
    expect(JSON.parse(h.ecrit).d).toMatchObject({ status: "active", httpStatus: 200 });
  });
});
