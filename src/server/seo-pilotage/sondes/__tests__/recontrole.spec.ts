import { describe, expect, it, vi } from "vitest";

import { sondeExploration } from "../exploration";
import { cheminsExplores, paginationPlusUn, tacheSondes } from "../tache";

const rep = (corps: string, init: ResponseInit = { status: 200 }) => new Response(corps, init);
const sansPause = async () => {};

/** Site fictif : `etat[chemin]` change quand la revalidation est reçue. */
function site(initial: Record<string, number>, apres: Record<string, number>) {
  let revalide = false;
  const revalidations: string[] = [];
  const f = vi.fn(async (u: string, init?: RequestInit) => {
    if (u.endsWith("/api/internal/revalidate")) {
      revalide = true;
      revalidations.push(String(init?.body));
      return rep("{}");
    }
    const chemin = new URL(u).pathname;
    const statut = (revalide ? apres : initial)[chemin] ?? 200;
    return rep("<html></html>", { status: statut, headers: { "cf-cache-status": "HIT" } });
  });
  return { f, revalidations };
}

const base = (f: unknown, plan: string[], extra = {}) => ({
  fetcher: f as never,
  hote: "axion-ia.com",
  chemins: ["/fr/a"],
  plan: new Set(plan),
  pause: sansPause,
  attendre: vi.fn(async () => {}),
  revalider: async (c: string) => {
    await (f as typeof fetch)("https://axion-ia.com/api/internal/revalidate", {
      method: "POST",
      body: JSON.stringify({ paths: [c] }),
    });
    return true;
  },
  ...extra,
});

describe("recontrôle des URL du plan", () => {
  it("404 puis 200 après revalidation : aucune alerte", async () => {
    const { f, revalidations } = site({ "/fr/a": 404 }, { "/fr/a": 200 });
    const deps = base(f, ["/fr/a"]);
    const r = await sondeExploration(deps);
    expect(deps.attendre).toHaveBeenCalledWith(120_000);
    expect(revalidations).toHaveLength(1);
    expect(r.defautsConfirmes).toEqual([]);
  });

  it("404 persistant : une alerte, avec le chemin et cf-cache-status", async () => {
    const { f } = site({ "/fr/a": 404 }, { "/fr/a": 404 });
    const r = await sondeExploration(base(f, ["/fr/a"]));
    expect(r.defautsConfirmes).toEqual([{ chemin: "/fr/a", motif: "404", cfCacheStatus: "HIT" }]);
  });

  it("URL hors plan : aucun recontrôle, aucune revalidation, aucune alerte", async () => {
    const { f, revalidations } = site({ "/fr/a": 404 }, { "/fr/a": 404 });
    const deps = base(f, ["/fr/autre"]);
    const r = await sondeExploration(deps);
    expect(deps.attendre).not.toHaveBeenCalled();
    expect(revalidations).toHaveLength(0);
    expect(r.defautsConfirmes).toEqual([]);
  });

  it("dernière page + 1 qui répond 200 est signalée ; en 404 : rien", async () => {
    const f = vi.fn(async (u: string) => rep("x", { status: u.endsWith("-3.xml") ? 200 : 404 }));
    const r = await sondeExploration({
      fetcher: f as never,
      hote: "axion-ia.com",
      chemins: [],
      attendus404: ["/sitemap/v-3.xml", "/sitemap/w-2.xml"],
      pause: sansPause,
    });
    expect(r.paginationSans404).toEqual(["/sitemap/v-3.xml"]);
    expect(r.defautsConfirmes).toEqual([]);
  });
});

describe("tirage sur tous les plans", () => {
  it("couvre chaque plan et calcule dernière page + 1", () => {
    const plans = [
      {
        plan: "/sitemap/pages.xml",
        urls: ["https://axion-ia.com/fr/p1", "https://axion-ia.com/fr/p2"],
      },
      { plan: "/sitemap/villes-x.xml", urls: ["https://axion-ia.com/fr/v1"] },
      { plan: "/sitemap/villes-x-2.xml", urls: ["https://axion-ia.com/fr/v2"] },
      { plan: "/sitemap/villes-x-3.xml", urls: ["https://axion-ia.com/fr/v3"] },
    ];
    const tirage = cheminsExplores(plans, new Date("2026-12-16T00:00:00Z"), "axion-ia.com");
    for (const c of ["/fr/v1", "/fr/v2", "/fr/v3"]) expect(tirage).toContain(c);
    expect(tirage.some((c) => c.startsWith("/fr/p"))).toBe(true);
    expect(paginationPlusUn(plans)).toEqual(["/sitemap/villes-x-4.xml"]);
  });

  it("tâche complète : revalidation par secret, alerte émise une fois sur 404 persistant", async () => {
    const index =
      "<sitemapindex><sitemap><loc>https://axion-ia.com/sitemap/pages.xml</loc></sitemap></sitemapindex>";
    const pages = "<urlset><url><loc>https://axion-ia.com/fr/casse</loc></url></urlset>";
    const appels: string[] = [];
    const f = vi.fn(async (u: string, init?: RequestInit) => {
      appels.push(`${init?.method ?? "GET"} ${u}`);
      if (u.endsWith("/sitemap.xml")) return rep(index);
      if (u.endsWith("/sitemap/pages.xml")) return rep(pages);
      if (u.endsWith("/fr/casse")) return rep("", { status: 404 });
      return rep("<html></html>");
    });
    const alerter = vi.fn(async () => {});
    const upsert = vi.fn(async () => ({}));
    await tacheSondes({
      prisma: { contentGenConfig: { upsert } } as never,
      env: { SEO_SONDES_ENABLED: "true", REVALIDATE_SECRET: "s" },
      fetcher: f as never,
      pause: sansPause,
      attendre: async () => {},
      alerter,
      lireCertificat: async () => null,
    });
    expect(appels).toContain("POST https://axion-ia.com/api/internal/revalidate");
    expect(appels.some((a) => a.includes("cloudflare"))).toBe(false);
    expect(alerter).toHaveBeenCalledTimes(1);
  });
});
