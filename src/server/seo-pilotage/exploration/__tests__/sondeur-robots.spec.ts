import { describe, expect, it, vi } from "vitest";

import { alertesSondeurRobots, type SondeurRobotsLu } from "../../alertes/detecteurs";
import {
  CLE_SONDEUR_ROBOTS,
  echantillonTtfb,
  ECHANTILLON_TTFB,
  etatRobotsTxt,
  mesurerTtfb,
  tacheSondeurRobots,
  typeDeUrl,
} from "../sondeur-robots";

describe("typeDeUrl", () => {
  it("classe page, ?_rsc=, Markdown, plan, autre", () => {
    expect(typeDeUrl("/fr/audit")).toBe("page");
    expect(typeDeUrl("/fr/appel?_rsc=abc")).toBe("rsc");
    expect(typeDeUrl("/fr?depuis=x&_rsc=1")).toBe("rsc");
    expect(typeDeUrl("/api/markdown/faq/x")).toBe("fichiers-ia");
    expect(typeDeUrl("/llms.txt")).toBe("fichiers-ia");
    expect(typeDeUrl("/llms-full.txt")).toBe("fichiers-ia");
    expect(typeDeUrl("/robots.txt")).toBe("plan");
    expect(typeDeUrl("/sitemap-blog.xml")).toBe("plan");
    expect(typeDeUrl("/robots.txt")).toBe("plan");
    expect(typeDeUrl("/_next/static/a.js")).toBe("autre");
    expect(typeDeUrl("/fr/logo.png")).toBe("autre");
  });
});

describe("mesurerTtfb", () => {
  it("p75 des délais, les 5xx comptent comme échecs", async () => {
    let t = 0;
    const horloge = () => t;
    const delais = [100, 200, 300, 400];
    let i = 0;
    const fetcher = vi.fn(async () => {
      t += delais[i++] ?? 0;
      return new Response(null, { status: i === 4 ? 503 : 200 });
    });
    const r = await mesurerTtfb({
      fetcher: fetcher as never,
      hote: "axion-ia.com",
      chemins: ["/a", "/b", "/c", "/d"],
      horloge,
      pause: async () => undefined,
    });
    expect(r).toEqual({ mesures: 3, echecs: 1, p75Ms: 300 });
  });
  it("un 3xx ou un 404 n'est pas une mesure (seuls les 2xx comptent)", async () => {
    let t = 0;
    const statuts = [301, 404, 200];
    let i = 0;
    const fetcher = vi.fn(async () => {
      t += 1;
      return new Response(null, { status: statuts[i++] ?? 200 });
    });
    const r = await mesurerTtfb({
      fetcher: fetcher as never,
      hote: "axion-ia.com",
      chemins: ["/a", "/b", "/c"],
      horloge: () => t,
      pause: async () => undefined,
    });
    expect(r.mesures).toBe(1);
    expect(r.echecs).toBe(2);
  });
  it("échantillon : 30 pages, les 12 stratégiques d'abord, sans doublon", () => {
    const urls = Array.from({ length: 100 }, (_, i) => `https://axion-ia.com/fr/p${i}`);
    const e = echantillonTtfb(
      [...urls, "https://axion-ia.com/fr/audit"],
      new Date("2026-12-08"),
      "axion-ia.com",
    );
    expect(e).toHaveLength(ECHANTILLON_TTFB);
    expect(e[0]).toBe("/fr");
    expect(new Set(e).size).toBe(30);
  });
});

describe("etatRobotsTxt", () => {
  const t0 = new Date("2026-12-08T07:47:00Z");
  it("première mesure : empreinte sans « modifié » ; identique : inchangé ; différent : date", () => {
    const a = etatRobotsTxt("User-agent: *\nAllow: /", null, t0);
    expect(a.modifieLe).toBeNull();
    expect(etatRobotsTxt("User-agent: *\nAllow: /", a, new Date("2026-12-09"))).toEqual(a);
    const b = etatRobotsTxt("User-agent: *\nDisallow: /", a, new Date("2026-12-09T07:47:00Z"));
    expect(b.empreinte).not.toBe(a.empreinte);
    expect(b.modifieLe).toBe("2026-12-09T07:47:00.000Z");
  });
  it("robots.txt illisible : l'état précédent est gardé", () => {
    const a = etatRobotsTxt("x", null, t0);
    expect(etatRobotsTxt(null, a, t0)).toEqual(a);
  });
});

describe("tacheSondeurRobots", () => {
  const prisma = () => ({
    contentGenConfig: { findUnique: vi.fn(async () => null), upsert: vi.fn(async () => ({})) },
  });
  it("éteinte : aucun réseau, aucune lecture, aucune écriture", async () => {
    const p = prisma();
    const f = vi.fn();
    const r = await tacheSondeurRobots({ prisma: p as never, env: {}, fetcher: f as never });
    expect(r).toMatchObject({ issue: "saute", motif: "sondeur_robots_eteint" });
    expect(f).not.toHaveBeenCalled();
    expect(p.contentGenConfig.upsert).not.toHaveBeenCalled();
  });
  it("allumée : écrit l'instantané sous la clé attendue", async () => {
    const p = prisma();
    const fetcher = vi.fn(async (url: unknown) =>
      String(url).endsWith("/robots.txt")
        ? new Response("User-agent: *\nAllow: /")
        : new Response("<html></html>", { status: 200 }),
    );
    const r = await tacheSondeurRobots({
      prisma: p as never,
      env: { EXPLORATION_SONDEUR_ROBOTS_ENABLED: "true" },
      fetcher: fetcher as never,
      pause: async () => undefined,
      maintenant: () => new Date("2026-12-08T07:47:00Z"),
    });
    expect(r).toMatchObject({ issue: "fait", robots: null });
    const arg = (
      p.contentGenConfig.upsert.mock.calls[0] as unknown as [{ where: { key: string } }]
    )[0];
    expect(arg.where.key).toBe(CLE_SONDEUR_ROBOTS);
    // Sans jeton Cloudflare : « indisponible » est écrit, jamais un faux « 0 vérifié ».
    expect(JSON.stringify(arg)).toContain('"statut":"indisponible"');
  });
});

describe("alertesSondeurRobots", () => {
  const NOW = new Date("2026-12-08T09:00:00Z");
  const sain: SondeurRobotsLu = {
    mesureLe: "2026-12-08T07:47:00Z",
    googlebot: { total: 1000, page: 800, refus: 0, erreurs5xx: 0 },
    bingRefus: 0,
    bingErreurs5xx: 0,
    ttfbP75Ms: 300,
    robotsTxtModifieLe: null,
  };
  it("rien quand tout va bien ou quand la donnée manque ou est périmée", () => {
    expect(alertesSondeurRobots(sain, NOW)).toEqual([]);
    expect(alertesSondeurRobots(null, NOW)).toEqual([]);
    expect(
      alertesSondeurRobots({ ...sain, ttfbP75Ms: 900, mesureLe: "2026-12-01T00:00:00Z" }, NOW),
    ).toEqual([]);
  });
  it("part « autre » > 30 % (ou pages < 50 %), seulement au-dessus du plancher", () => {
    const cles = (s: SondeurRobotsLu) => alertesSondeurRobots(s, NOW).map((a) => a.cle);
    expect(
      cles({ ...sain, googlebot: { total: 1000, page: 400, refus: 0, erreurs5xx: 0 } }),
    ).toEqual(["robots-part-autre"]);
    // 60 % de pages : plus d'alerte (ancien seuil réel de 70 %)
    expect(
      cles({ ...sain, googlebot: { total: 1000, page: 600, refus: 0, erreurs5xx: 0 } }),
    ).toEqual([]);
    expect(cles({ ...sain, googlebot: { total: 100, page: 10, refus: 0, erreurs5xx: 0 } })).toEqual(
      [],
    );
  });
  it("refus 403/429, 5xx, TTFB p75 > 500 ms, robots.txt modifié", () => {
    const cles = alertesSondeurRobots(
      {
        ...sain,
        googlebot: { total: 1000, page: 800, refus: 3, erreurs5xx: 0 },
        ttfbP75Ms: 650,
        robotsTxtModifieLe: "2026-12-08T07:47:00Z",
      },
      NOW,
    ).map((a) => a.cle);
    expect(cles).toEqual([
      "robots-refus",
      "robots-ttfb",
      "robots-txt-modifie:2026-12-08T07:47:00Z",
    ]);
    expect(alertesSondeurRobots({ ...sain, bingRefus: 3 }, NOW).map((a) => a.cle)).toEqual([
      "robots-refus",
    ]);
    // un 503 ou un 429 isolés ne déclenchent rien
    expect(
      alertesSondeurRobots(
        { ...sain, googlebot: { total: 1000, page: 800, refus: 1, erreurs5xx: 2 }, bingRefus: 1 },
        NOW,
      ),
    ).toEqual([]);
    // les chiffres de Bing ne mélangent plus refus et 5xx
    const a = alertesSondeurRobots({ ...sain, bingErreurs5xx: 4 }, NOW)[0];
    expect(a?.quoi).toContain("0 refus");
    expect(a?.quoi).toContain("4 erreur");
    expect(
      alertesSondeurRobots({ ...sain, robotsTxtModifieLe: "2026-12-01T00:00:00Z" }, NOW),
    ).toEqual([]);
  });
});
