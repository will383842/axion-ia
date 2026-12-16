import { describe, expect, it, vi } from "vitest";

import { alertesSondeurRobots, type SondeurRobotsLu } from "../../alertes/detecteurs";
import {
  analyserJournalRobots,
  CLE_SONDEUR_ROBOTS,
  echantillonTtfb,
  ECHANTILLON_TTFB,
  etatRobotsTxt,
  mesurerTtfb,
  PARALLELISME_DNS,
  tacheSondeurRobots,
  typeDeUrl,
} from "../sondeur-robots";

const IP_GOOGLE = "66.249.66.1";
const IP_FAUSSE = "203.0.113.9";
const dns = {
  reverse: async (ip: string) =>
    ip === IP_GOOGLE ? ["crawl-66-249-66-1.googlebot.com"] : ["x.example.net"],
  resolve: async () => [IP_GOOGLE],
};
const ligne = (ua: string, ip: string, uri: string, status: number, duration = 0.2) =>
  JSON.stringify({
    status,
    duration,
    request: { client_ip: ip, uri, headers: { "User-Agent": [ua] } },
  });
const GB = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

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

describe("analyserJournalRobots", () => {
  it("compte les robots vérifiés, écarte les imitateurs, et ne sort AUCUNE adresse ni chemin", async () => {
    const lignes = [
      ligne(GB, IP_GOOGLE, "/fr/audit", 200, 0.1),
      ligne(GB, IP_GOOGLE, "/fr/appel?_rsc=z", 200, 0.3),
      ligne(GB, IP_GOOGLE, "/api/markdown/faq/secret-slug", 429),
      ligne(GB, IP_GOOGLE, "/fr/blog", 503),
      ligne(GB, IP_FAUSSE, "/fr/audit", 200),
      ligne("GPTBot/1.1", IP_FAUSSE, "/fr/audit", 200),
      ligne("Mozilla/5.0 Firefox", IP_FAUSSE, "/fr", 200),
      "pas du json",
    ];
    const r = await analyserJournalRobots(lignes, dns);
    expect(r.ecartes).toBe(1);
    const g = r.robots.find((x) => x.robot === "googlebot");
    expect(g).toMatchObject({ verifie: true, total: 4, refus: 1, erreurs5xx: 1 });
    expect(g?.parType).toEqual({ page: 2, rsc: 1, "fichiers-ia": 1, plan: 0, autre: 0 });
    expect(g?.dureeP75Ms).toBe(200);
    expect(r.robots.find((x) => x.robot === "gptbot")).toMatchObject({ verifie: false, total: 1 });
    const sortie = JSON.stringify(r);
    expect(sortie).not.toContain(IP_GOOGLE);
    expect(sortie).not.toContain(IP_FAUSSE);
    expect(sortie).not.toContain("secret-slug");
  });
});

describe("analyserJournalRobots : DNS en parallèle borné", () => {
  it("vérifie les adresses par lots de PARALLELISME_DNS, sans fuite d'adresse", async () => {
    let enCours = 0;
    let max = 0;
    const dnsLent = {
      reverse: async () => {
        enCours += 1;
        max = Math.max(max, enCours);
        await new Promise((r) => setTimeout(r, 5));
        enCours -= 1;
        return ["crawl.googlebot.com"];
      },
      resolve: async () => ["198.51.100.1"],
    };
    const lignes = Array.from({ length: 20 }, (_, i) =>
      ligne(GB, `198.51.100.${i + 1}`, "/fr", 200),
    );
    const r = await analyserJournalRobots(lignes, dnsLent);
    expect(max).toBeGreaterThan(1);
    expect(max).toBeLessThanOrEqual(PARALLELISME_DNS);
    expect(JSON.stringify(r)).not.toMatch(/198\.51\.100/);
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
      env: { EXPLORATION_SONDEUR_ROBOTS_ENABLED: "true", EXPLORATION_CADDY_LOG: "/j.log" },
      fetcher: fetcher as never,
      lireJournal: async () => [ligne(GB, IP_GOOGLE, "/fr", 200)],
      dns,
      pause: async () => undefined,
      maintenant: () => new Date("2026-12-08T07:47:00Z"),
    });
    expect(r).toMatchObject({ issue: "fait", robots: 1 });
    const arg = (
      p.contentGenConfig.upsert.mock.calls[0] as unknown as [{ where: { key: string } }]
    )[0];
    expect(arg.where.key).toBe(CLE_SONDEUR_ROBOTS);
    expect(JSON.stringify(arg)).not.toContain(IP_GOOGLE);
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
