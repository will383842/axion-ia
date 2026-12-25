import { describe, expect, it, vi } from "vitest";

import { collecterExplorationCloudflare } from "../cloudflare";
import { analyserJournalCaddy, verifierRobotParDnsInverse } from "../caddy";
import { classerRobotExploration } from "../robots";
import { instantaneEstPerime, tacheExploration } from "../tache";

const ENV_OK = { CLOUDFLARE_API_TOKEN: "jeton-test", CLOUDFLARE_ZONE_ID: "zone-test" };
const NOW = () => new Date("2026-12-04T06:00:00Z");

const groupes = (jour: string) => [
  {
    count: 40,
    dimensions: { date: jour, userAgent: "Mozilla/5.0 Googlebot/2.1", edgeResponseStatus: 200 },
  },
  {
    count: 3,
    dimensions: { date: jour, userAgent: "Mozilla/5.0 Googlebot/2.1", edgeResponseStatus: 404 },
  },
  { count: 9, dimensions: { date: jour, userAgent: "bingbot/2.0", edgeResponseStatus: 301 } },
  { count: 5, dimensions: { date: jour, userAgent: "GPTBot/1.1", edgeResponseStatus: 200 } },
];

const repGraphql = (g: unknown[]) =>
  new Response(
    JSON.stringify({ data: { viewer: { zones: [{ httpRequestsAdaptiveGroups: g }] } } }),
    {
      status: 200,
    },
  );

describe("classement des robots", () => {
  it("Googlebot, Bingbot, robots IA ; le reste est ignoré", () => {
    expect(classerRobotExploration("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe("googlebot");
    expect(classerRobotExploration("Mozilla/5.0 bingbot/2.0")).toBe("bingbot");
    expect(classerRobotExploration("GPTBot/1.1")).toBe("gptbot");
    expect(classerRobotExploration("Mozilla/5.0 Firefox")).toBeNull();
  });
});

describe("Cloudflare : « indisponible » sans jeton, sans droit, ou sur panne", () => {
  it("jeton ou zone absents : aucun appel réseau", async () => {
    const f = vi.fn();
    for (const env of [{}, { CLOUDFLARE_API_TOKEN: "x" }]) {
      const r = await collecterExplorationCloudflare({ env, fetchFn: f as never, maintenant: NOW });
      expect(r.statut).toBe("indisponible");
    }
    expect(f).not.toHaveBeenCalled();
  });

  it("jeton à droit Analytics:Read seulement : une seule URL (GraphQL), lecture seule, POST de requête `query`", async () => {
    const f = vi.fn(async () => repGraphql(groupes("2026-12-03")));
    await collecterExplorationCloudflare({ env: ENV_OK, fetchFn: f as never, maintenant: NOW });
    expect(f).toHaveBeenCalled();
    for (const [url, init] of f.mock.calls as unknown as Array<[string, RequestInit]>) {
      expect(url).toBe("https://api.cloudflare.com/client/v4/graphql");
      expect(String(init.body)).not.toMatch(/mutation/i);
      expect(String(init.body)).not.toMatch(/clientIP|clientRequestPath/);
    }
  });

  it("403 : « indisponible » qui nomme le droit Analytics:Read, sans écho du corps", async () => {
    const r = await collecterExplorationCloudflare({
      env: ENV_OK,
      fetchFn: (async () => new Response("secret-corps", { status: 403 })) as never,
      maintenant: NOW,
    });
    expect(r.statut).toBe("indisponible");
    expect(JSON.stringify(r)).toContain("Analytics:Read");
    expect(JSON.stringify(r)).not.toContain("secret-corps");
  });

  it("agrège par robot et par code HTTP", async () => {
    const r = await collecterExplorationCloudflare({
      env: ENV_OK,
      fetchFn: (async (_u: string, init: RequestInit) => {
        const jour = (JSON.parse(String(init.body)) as { variables: { jour: string } }).variables
          .jour;
        return repGraphql(groupes(jour));
      }) as never,
      maintenant: NOW,
    });
    if (r.statut !== "ok") throw new Error("attendu ok");
    const g = r.lignes.filter((l) => l.robot === "googlebot" && l.code === 404);
    expect(g.length).toBeGreaterThan(0);
    expect(r.lignes.find((l) => l.robot === "bingbot")?.code).toBe(301);
  });
});

describe("Caddy + DNS inverse : un faux Googlebot est écarté", () => {
  const ligne = (ip: string, ua: string, status = 200) =>
    JSON.stringify({ request: { remote_ip: ip, headers: { "User-Agent": [ua] } }, status });
  const UA_G = "Mozilla/5.0 Googlebot/2.1";

  it("DNS inverse faux ou aller-retour incohérent : refusé", async () => {
    const vrai = {
      reverse: async () => ["crawl-66-249-66-1.googlebot.com"],
      resolve: async () => ["66.249.66.1"],
    };
    expect(await verifierRobotParDnsInverse("googlebot", "66.249.66.1", vrai)).toBe(true);
    const faux = { reverse: async () => ["evil.example.net"], resolve: async () => ["1.2.3.4"] };
    expect(await verifierRobotParDnsInverse("googlebot", "1.2.3.4", faux)).toBe(false);
    const incoherent = {
      reverse: async () => ["crawl.googlebot.com"],
      resolve: async () => ["9.9.9.9"],
    };
    expect(await verifierRobotParDnsInverse("googlebot", "1.2.3.4", incoherent)).toBe(false);
    const panne = {
      reverse: async () => {
        throw new Error("ENOTFOUND");
      },
      resolve: async () => [],
    };
    expect(await verifierRobotParDnsInverse("googlebot", "1.2.3.4", panne)).toBe(false);
  });

  it("le faux Googlebot est compté à part, jamais dans « vérifié » ; aucune IP en sortie", async () => {
    const dns = {
      reverse: async (ip: string) =>
        ip === "66.249.66.1" ? ["crawl.googlebot.com"] : ["evil.example.net"],
      resolve: async () => ["66.249.66.1"],
    };
    const r = await analyserJournalCaddy(
      [
        ligne("66.249.66.1", UA_G),
        ligne("203.0.113.7", UA_G),
        ligne("203.0.113.7", UA_G, 404),
        "pas du json",
      ],
      dns,
    );
    expect(r.verifies).toEqual([{ robot: "googlebot", code: 200, nombre: 1 }]);
    expect(r.ecartes).toBe(2);
    expect(JSON.stringify(r)).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
  });
});

describe("tâche : éteinte par défaut, aucune IP ni URL dans les journaux", () => {
  const prisma = () => ({
    contentGenConfig: { upsert: vi.fn(async () => ({})) },
  });

  it("interrupteur éteint : rien ne part", async () => {
    const f = vi.fn();
    const p = prisma();
    const r = await tacheExploration({ prisma: p as never, env: ENV_OK, fetchFn: f as never });
    expect(r).toMatchObject({ issue: "saute", motif: "exploration_eteinte" });
    expect(f).not.toHaveBeenCalled();
    expect(p.contentGenConfig.upsert).not.toHaveBeenCalled();
  });

  it("allumé sans jeton : « indisponible », rien d'écrit, état normal", async () => {
    const p = prisma();
    const r = await tacheExploration({
      prisma: p as never,
      env: { EXPLORATION_MAISON_ENABLED: "true" },
    });
    expect(r).toMatchObject({ issue: "saute", anormal: false });
    expect(p.contentGenConfig.upsert).not.toHaveBeenCalled();
  });

  it("allumé avec jeton : écrit un instantané agrégé", async () => {
    const p = prisma();
    const r = await tacheExploration({
      prisma: p as never,
      env: { ...ENV_OK, EXPLORATION_MAISON_ENABLED: "true" },
      maintenant: NOW,
      fetchFn: (async (_u: string, init: RequestInit) => {
        const jour = (JSON.parse(String(init.body)) as { variables: { jour: string } }).variables
          .jour;
        return repGraphql(groupes(jour));
      }) as never,
    });
    expect(r.issue).toBe("fait");
    expect(p.contentGenConfig.upsert).toHaveBeenCalledTimes(1);
  });
  it("journal Caddy configuré mais illisible : « indisponible » (null), jamais « 0 vérifié »", async () => {
    const p = prisma();
    const r = await tacheExploration({
      prisma: p as never,
      env: {
        ...ENV_OK,
        EXPLORATION_MAISON_ENABLED: "true",
        EXPLORATION_CADDY_LOG: "/chemin/inexistant/caddy.log",
      },
      maintenant: NOW,
      fetchFn: (async (_u: string, init: RequestInit) => {
        const jour = (JSON.parse(String(init.body)) as { variables: { jour: string } }).variables
          .jour;
        return repGraphql(groupes(jour));
      }) as never,
    });
    expect(r.issue).toBe("fait");
    const valeur = (
      p.contentGenConfig.upsert.mock.calls[0] as unknown as [
        { create: { value: Record<string, unknown> } },
      ]
    )[0].create.value;
    expect(valeur["caddyVerifie"]).toBeNull();
    expect(valeur["caddyEcartes"]).toBeNull();
  });

  it("DNS inverse qui ne répond jamais : borné par un délai, adresse non vérifiée", async () => {
    vi.useFakeTimers();
    try {
      const dnsMuet = {
        reverse: () => new Promise<string[]>(() => {}),
        resolve: () => new Promise<string[]>(() => {}),
      };
      const p = verifierRobotParDnsInverse("googlebot", "203.0.113.9", dnsMuet);
      await vi.advanceTimersByTimeAsync(3500);
      await expect(p).resolves.toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("péremption de l'instantané", () => {
  it("périmé au-delà de 4 jours ou si la date est illisible", () => {
    const now = new Date("2026-12-10T00:00:00Z");
    expect(instantaneEstPerime("2026-12-07T00:00:00Z", now)).toBe(false);
    expect(instantaneEstPerime("2026-12-05T23:00:00Z", now)).toBe(true);
    expect(instantaneEstPerime("n'importe quoi", now)).toBe(true);
  });
});

describe("aucun jour exploitable : le relevé précédent reste (répétition du 24/12)", () => {
  const tronquee = Array.from({ length: 10_000 }, () => groupes("2026-12-03")[0]);
  it.each([
    ["tronquée", tronquee, "tronquées"],
    ["vide", [], "aucun passage"],
  ])("réponse %s : saut anormal, rien n'est écrit", async (_nom, g, motif) => {
    const upsert = vi.fn();
    const r = await tacheExploration({
      env: { ...ENV_OK, EXPLORATION_MAISON_ENABLED: "true" },
      fetchFn: (async () => repGraphql(g)) as never,
      maintenant: NOW,
      prisma: { contentGenConfig: { upsert } } as never,
    });
    expect(r).toMatchObject({ issue: "saute", anormal: true });
    expect(JSON.stringify(r)).toContain(motif);
    expect(upsert).not.toHaveBeenCalled();
  });
});
