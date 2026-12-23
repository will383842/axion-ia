import { describe, expect, it, vi } from "vitest";

import { collecterAnalytiqueHoraire, REQUETE_HORAIRE } from "../analytics-horaire";

const ENV_OK = {
  EXPLORATION_HORAIRE_ENABLED: "true",
  CLOUDFLARE_ANALYTICS_TOKEN: "jeton-test",
  CLOUDFLARE_ZONE_ID: "zone-test",
};
const NOW = () => new Date("2026-03-10T14:25:00Z");

type Groupe = { count: number; dimensions: Record<string, unknown> };

function reponse(z: { codes?: Groupe[]; cache?: Groupe[]; robots?: Groupe[] } = {}, extra = {}) {
  const zone = { codes: [], cache: [], robots: [], ...z };
  return new Response(JSON.stringify({ data: { viewer: { zones: [zone] } }, ...extra }), {
    status: 200,
  });
}

const g = (count: number, host: string, dims: Record<string, unknown>): Groupe => ({
  count,
  dimensions: { clientRequestHTTPHost: host, ...dims },
});

const fetchRendant = (f: () => Response) => vi.fn(async (_u: unknown, _i?: RequestInit) => f());

const collecter = (fetchFn: unknown, env: Record<string, string> = ENV_OK, heures?: number) =>
  collecterAnalytiqueHoraire({
    env,
    fetchFn: fetchFn as typeof fetch,
    maintenant: NOW,
    ...(heures === undefined ? {} : { heures }),
  });

describe("P-obs-6 : module inactif sans erreur", () => {
  it.each([
    ["drapeau absent", { ...ENV_OK, EXPLORATION_HORAIRE_ENABLED: "" }],
    ["drapeau différent de « true »", { ...ENV_OK, EXPLORATION_HORAIRE_ENABLED: "1" }],
    ["jeton absent", { ...ENV_OK, CLOUDFLARE_ANALYTICS_TOKEN: "" }],
    ["zone absente", { ...ENV_OK, CLOUDFLARE_ZONE_ID: "" }],
  ])("%s : aucun appel", async (_nom, env) => {
    const f = fetchRendant(() => reponse());
    expect((await collecter(f, env)).statut).toBe("inactif");
    expect(f).not.toHaveBeenCalled();
  });

  it("ne se replie jamais sur le jeton de purge", async () => {
    const f = fetchRendant(() => reponse());
    const env = { ...ENV_OK, CLOUDFLARE_ANALYTICS_TOKEN: "", CLOUDFLARE_API_TOKEN: "purge" };
    expect((await collecter(f, env)).statut).toBe("inactif");
    expect(f).not.toHaveBeenCalled();
  });

  it("aucun appel pendant la construction du site", async () => {
    const f = fetchRendant(() => reponse());
    const env = { ...ENV_OK, DATABASE_URL: "postgresql://stub@stub.invalid/stub" };
    expect((await collecter(f, env)).statut).toBe("indisponible");
    expect(f).not.toHaveBeenCalled();
  });
});

describe("P-obs-6 : lecture horaire", () => {
  it("demande le statut du cache et l'hôte, sur la dernière heure finie", async () => {
    const f = fetchRendant(() => reponse());
    await collecter(f);
    expect(REQUETE_HORAIRE).toContain("cacheStatus");
    expect(REQUETE_HORAIRE).toContain("clientRequestHTTPHost");
    expect(REQUETE_HORAIRE).not.toMatch(/clientIP/);
    expect(f).toHaveBeenCalledTimes(1);
    const init = f.mock.calls[0]?.[1];
    expect((init?.headers as Record<string, string>)["authorization"]).toBe("Bearer jeton-test");
    expect(JSON.parse(String(init?.body)).variables).toEqual({
      zone: "zone-test",
      debut: "2026-03-10T13:00:00Z",
      fin: "2026-03-10T14:00:00Z",
    });
  });

  it("agrège 5xx, 404, taux de HIT et robots par heure et par hôte", async () => {
    const f = fetchRendant(() =>
      reponse({
        codes: [
          g(3, "a.test", { edgeResponseStatus: 500 }),
          g(2, "a.test", { edgeResponseStatus: 503 }),
          g(7, "a.test", { edgeResponseStatus: 404 }),
          g(1, "b.test", { edgeResponseStatus: 404 }),
        ],
        cache: [
          g(60, "a.test", { cacheStatus: "hit" }),
          g(40, "a.test", { cacheStatus: "miss" }),
          g(10, "b.test", { cacheStatus: "dynamic" }),
        ],
        robots: [
          g(4, "a.test", { userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1)" }),
          g(1, "a.test", { userAgent: "Googlebot-Image/1.0" }),
          g(2, "a.test", { userAgent: "Mozilla/5.0; GPTBot/1.2" }),
          g(9, "a.test", { userAgent: "Mozilla/5.0 Safari" }),
        ],
      }),
    );
    const r = await collecter(f);
    expect(r).toEqual({
      statut: "ok",
      incomplets: 0,
      heuresLues: ["2026-03-10T13:00:00Z"],
      heuresEnEchec: [],
      heuresIncompletes: [],
      lignes: [
        {
          heure: "2026-03-10T13:00:00Z",
          hote: "a.test",
          requetes: 100,
          erreurs5xx: 5,
          erreurs404: 7,
          tauxHit: 0.6,
          robots: { googlebot: 5, gptbot: 2 },
        },
        {
          heure: "2026-03-10T13:00:00Z",
          hote: "b.test",
          requetes: 10,
          erreurs5xx: 0,
          erreurs404: 1,
          tauxHit: 0,
          robots: {},
        },
      ],
    });
    expect(JSON.stringify(r)).not.toMatch(/Mozilla/);
  });

  it("une requête par heure, bornées à 24", async () => {
    const f = fetchRendant(() => reponse());
    await collecter(f, ENV_OK, 3);
    expect(f).toHaveBeenCalledTimes(3);
    f.mockClear();
    await collecter(f, ENV_OK, 500);
    expect(f).toHaveBeenCalledTimes(24);
  });

  it("une heure tronquée est comptée dans « incomplets » et n'est pas rendue", async () => {
    const plein = Array.from({ length: 10_000 }, () => g(1, "a.test", { cacheStatus: "hit" }));
    const r = await collecter(fetchRendant(() => reponse({ cache: plein })));
    expect(r).toEqual({
      statut: "ok",
      incomplets: 1,
      heuresLues: [],
      heuresEnEchec: [],
      heuresIncompletes: ["2026-03-10T13:00:00Z"],
      lignes: [],
    });
  });

  it("taux de HIT : revalidated, stale et updating sont servis par le cache", async () => {
    const f = fetchRendant(() =>
      reponse({
        cache: [
          g(10, "a.test", { cacheStatus: "hit" }),
          g(20, "a.test", { cacheStatus: "revalidated" }),
          g(30, "a.test", { cacheStatus: "stale" }),
          g(15, "a.test", { cacheStatus: "UPDATING" }),
          g(25, "a.test", { cacheStatus: "expired" }),
        ],
      }),
    );
    const r = await collecter(f);
    expect(r.statut === "ok" && r.lignes[0]?.tauxHit).toBe(0.75);
  });

  it.each([
    ["429", () => new Response("quota secret", { status: 429 })],
    ["403", () => new Response("secret", { status: 403 })],
  ])("%s : « indisponible », arrêt immédiat, sans écho", async (_nom, rendre) => {
    const f = fetchRendant(rendre);
    const r = await collecter(f, ENV_OK, 3);
    expect(r.statut).toBe("indisponible");
    expect(JSON.stringify(r)).not.toContain("secret");
    expect(f).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["500", () => new Response("secret", { status: 500 })],
    ["erreurs GraphQL", () => reponse({}, { errors: [{ message: "secret" }] })],
    ["forme inattendue", () => new Response("{}", { status: 200 })],
    ["corps illisible", () => new Response("secret", { status: 200 })],
  ])("%s partout : « indisponible », une requête par heure, sans écho", async (_nom, rendre) => {
    const f = fetchRendant(rendre);
    const r = await collecter(f, ENV_OK, 3);
    expect(r.statut).toBe("indisponible");
    expect(JSON.stringify(r)).not.toContain("secret");
    expect(f).toHaveBeenCalledTimes(3);
  });

  it("une heure en échec ne perd pas les autres", async () => {
    let n = 0;
    const f = fetchRendant(() => {
      n += 1;
      if (n === 2) throw new Error("secret");
      return reponse({ cache: [g(5, "a.test", { cacheStatus: "hit" })] });
    });
    const r = await collecter(f, ENV_OK, 3);
    expect(r).toMatchObject({
      statut: "ok",
      heuresLues: ["2026-03-10T11:00:00Z", "2026-03-10T13:00:00Z"],
      heuresEnEchec: ["2026-03-10T12:00:00Z"],
    });
    expect(r.statut === "ok" && r.lignes).toHaveLength(2);
  });
});
