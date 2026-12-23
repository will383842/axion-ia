import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  lirePlagesOfficielles,
  oublierPlages,
  TAILLE_MAX_LISTE,
  URL_PLAGES,
} from "../plages-robots";
import { verifierRobotsCloudflare } from "../verification-cloudflare";

const IP_GOOGLE = "192.0.2.10";
const IP_GOOGLE6 = "2001:db8:1::5";
const IP_BING = "198.51.100.20";
const IP_FAUSSE = "203.0.113.9";
const GB = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const BB = "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)";
const ENV = { CLOUDFLARE_API_TOKEN: "j", CLOUDFLARE_ZONE_ID: "z" };
const NOW = () => new Date("2026-12-08T07:47:00Z");

const groupe = (ip: string, ua: string, chemin: string, code: number, count = 1, qs = "") => ({
  count,
  dimensions: {
    clientIP: ip,
    userAgent: ua,
    clientRequestPath: chemin,
    clientRequestQuery: qs,
    edgeResponseStatus: code,
  },
});

/** Faux réseau : les deux listes officielles et l'API GraphQL. */
function reseau(groupes: unknown[], opt: { listes?: boolean; graphql?: number } = {}) {
  return vi.fn(async (url: unknown, _init?: RequestInit) => {
    const u = String(url);
    if (u === URL_PLAGES.googlebot || u === URL_PLAGES.bingbot) {
      if (opt.listes === false) return new Response("", { status: 500 });
      const prefixes =
        u === URL_PLAGES.googlebot
          ? [{ ipv4Prefix: "192.0.2.0/24" }, { ipv6Prefix: "2001:db8:1::/48" }]
          : [{ ipv4Prefix: "198.51.100.0/24" }];
      return Response.json({ prefixes });
    }
    if (opt.graphql) return new Response("", { status: opt.graphql });
    return Response.json({
      data: { viewer: { zones: [{ httpRequestsAdaptiveGroups: groupes }] } },
    });
  });
}

const lancer = (f: ReturnType<typeof reseau>, env: Record<string, string> = ENV) =>
  verifierRobotsCloudflare({ env, fetchFn: f as never, maintenant: NOW });

beforeEach(() => oublierPlages());

describe("verifierRobotsCloudflare", () => {
  it("ne retient que les adresses des plages officielles, sans sortir d'adresse ni de chemin", async () => {
    const r = await lancer(
      reseau([
        groupe(IP_GOOGLE, GB, "/fr/audit", 200, 5),
        groupe(IP_GOOGLE6, GB, "/fr/appel", 429, 2, "?_rsc=z"),
        groupe(IP_GOOGLE, GB, "/fr/secret-slug", 503),
        groupe(IP_BING, BB, "/robots.txt", 403, 3),
        groupe(IP_FAUSSE, GB, "/fr/audit", 200, 7),
        // Une adresse Bing ne vaut pas pour Googlebot.
        groupe(IP_BING, GB, "/fr/audit", 200, 1),
      ]),
    );
    if (r.statut !== "ok") throw new Error(r.raison);
    expect(r.ecartes).toBe(8);
    expect(r.incomplets).toBe(0);
    expect(r.robots).toEqual([
      expect.objectContaining({ robot: "bingbot", verifie: true, total: 3, refus: 3 }),
      expect.objectContaining({
        robot: "googlebot",
        total: 8,
        refus: 2,
        erreurs5xx: 1,
        parType: { page: 6, rsc: 2, "fichiers-ia": 0, plan: 0, autre: 0 },
        dureeP75Ms: null,
      }),
    ]);
    const sortie = JSON.stringify(r);
    expect(sortie).not.toMatch(/\d+\.\d+\.\d+\.\d+|[0-9a-f]{1,4}::?[0-9a-f]{1,4}:/i);
    expect(sortie).not.toContain("secret-slug");
  });

  it("lit la veille (UTC) par une requête de lecture avec l'adresse du visiteur", async () => {
    const f = reseau([]);
    await lancer(f);
    const corps = f.mock.calls
      .filter((c) => c[1]?.method === "POST")
      .map((c) => JSON.parse(String(c[1]?.body)) as { query: string; variables: { jour: string } });
    expect(corps).toHaveLength(2); // une requête par moteur
    expect(corps[0]?.variables.jour).toBe("2026-12-07");
    expect(corps[0]?.query).toMatch(/^query/);
    expect(corps[0]?.query).toContain("clientIP");
  });

  it("listes officielles illisibles : indisponible, et aucune adresse demandée", async () => {
    const f = reseau([groupe(IP_GOOGLE, GB, "/fr", 200)], { listes: false });
    expect(await lancer(f)).toMatchObject({ statut: "indisponible" });
    expect(f.mock.calls.some((c) => c[1]?.method === "POST")).toBe(false);
  });

  it("jeton absent, stub de build, refus : indisponible", async () => {
    const f = reseau([]);
    expect(await lancer(f, {})).toMatchObject({ statut: "indisponible" });
    expect(await lancer(f, { ...ENV, DATABASE_URL: "x@stub.invalid" })).toMatchObject({
      statut: "indisponible",
    });
    expect(f).not.toHaveBeenCalled();
    expect(await lancer(reseau([], { graphql: 403 }))).toMatchObject({ statut: "indisponible" });
  });

  it("réponse tronquée : remontée dans `incomplets`", async () => {
    const plein = Array.from({ length: 10_000 }, () => groupe(IP_GOOGLE, GB, "/fr", 200));
    const r = await lancer(reseau(plein));
    expect(r).toMatchObject({ statut: "ok", incomplets: 2 });
  });

  it("adresse absente ou illisible : indisponible, jamais un faux « 0 vérifié »", async () => {
    for (const ip of ["", "masquée", undefined as unknown as string]) {
      const r = await lancer(reseau([groupe(ip, GB, "/fr", 200, 50)]));
      expect(r).toMatchObject({ statut: "indisponible" });
    }
  });

  it("panne réseau : le motif ne reprend ni l'erreur, ni le jeton, ni une adresse", async () => {
    const f = reseau([]);
    const panne = vi.fn(async (url: unknown, init?: RequestInit) => {
      if (init?.method === "POST") throw new Error(`jeton-secret refusé pour ${IP_FAUSSE}`);
      return f(url, init);
    });
    const r = await lancer(panne as never, { ...ENV, CLOUDFLARE_API_TOKEN: "jeton-secret" });
    expect(r).toEqual({
      statut: "indisponible",
      raison: "Cloudflare ne répond pas pour le moment.",
    });
  });
});

describe("lirePlagesOfficielles", () => {
  it("garde les listes 24 h, puis les relit ; une panne garde la dernière liste connue", async () => {
    const t0 = Date.parse("2026-12-08T00:00:00Z");
    const f = reseau([]);
    await lirePlagesOfficielles(f as never, new Date(t0));
    await lirePlagesOfficielles(f as never, new Date(t0 + 3_600_000));
    expect(f).toHaveBeenCalledTimes(2);
    const panne = reseau([], { listes: false });
    const p = await lirePlagesOfficielles(panne as never, new Date(t0 + 25 * 3_600_000));
    expect(panne).toHaveBeenCalled();
    expect(p?.googlebot).toContain("192.0.2.0/24");
    // Trop vieille : on ne vérifie plus avec.
    expect(await lirePlagesOfficielles(panne as never, new Date(t0 + 8 * 86_400_000))).toBeNull();
  });

  const T = new Date("2026-12-08T00:00:00Z");
  const servir = (corps: string) => vi.fn(async () => new Response(corps));

  it("refuse une liste dont une plage est illisible ou trop large (elle validerait un imitateur)", async () => {
    const mauvaises = [
      { ipv4Prefix: "0.0.0.0/0" },
      { ipv4Prefix: "192.0.2.0/" },
      { ipv4Prefix: "192.0.2.0" },
      { ipv4Prefix: "192.0.2.0/33" },
      { ipv4Prefix: "999.0.2.0/24" },
      { ipv6Prefix: "::/0" },
      { ipv6Prefix: "2001:db8::/129" },
    ];
    for (const m of mauvaises) {
      oublierPlages();
      const f = servir(JSON.stringify({ prefixes: [{ ipv4Prefix: "192.0.2.0/24" }, m] }));
      expect(await lirePlagesOfficielles(f as never, T), JSON.stringify(m)).toBeNull();
    }
  });

  it("refuse une liste tronquée ou trop lourde, et ne suit aucune redirection", async () => {
    const bonne = JSON.stringify({ prefixes: [{ ipv4Prefix: "192.0.2.0/24" }] });
    expect(await lirePlagesOfficielles(servir(bonne.slice(0, -3)) as never, T)).toBeNull();
    const lourde = bonne + " ".repeat(TAILLE_MAX_LISTE);
    expect(await lirePlagesOfficielles(servir(lourde) as never, T)).toBeNull();
    const f = servir(bonne);
    expect(await lirePlagesOfficielles(f as never, T)).not.toBeNull();
    for (const c of f.mock.calls as unknown as Array<[string, RequestInit]>) {
      expect(c[1].redirect).toBe("error");
    }
  });
});
