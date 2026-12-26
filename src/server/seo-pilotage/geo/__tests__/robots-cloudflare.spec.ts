import { describe, expect, it, vi } from "vitest";

import {
  collecterRobotsCloudflare,
  enregistrerRobotsJours,
  REQUETE_ROBOTS_CLOUDFLARE,
  fenetreJours,
  tacheRobotsIa,
} from "../robots-cloudflare";

const ENV_OK = { CLOUDFLARE_API_TOKEN: "jeton-test", CLOUDFLARE_ZONE_ID: "zone-test" };
const NOW = () => new Date("2026-11-28T06:00:00Z");

function reponseGraphql(groupes: unknown[], erreurs?: unknown[]) {
  return new Response(
    JSON.stringify({
      data: { viewer: { zones: [{ httpRequestsAdaptiveGroups: groupes }] } },
      ...(erreurs ? { errors: erreurs } : {}),
    }),
    { status: 200 },
  );
}

describe("P-obs-7 : requête et refus", () => {
  it("demande le code de réponse et double les motifs sensibles à la casse", () => {
    expect(REQUETE_ROBOTS_CLOUDFLARE).toContain("edgeResponseStatus");
    expect(REQUETE_ROBOTS_CLOUDFLARE).toContain("%GPTBot%");
    expect(REQUETE_ROBOTS_CLOUDFLARE).toContain("%gptbot%");
    expect(REQUETE_ROBOTS_CLOUDFLARE).toContain("%Applebot%");
    expect(REQUETE_ROBOTS_CLOUDFLARE).not.toMatch(/google-extended/i);
  });

  it("la tâche enregistre les refus du dernier jour fini", async () => {
    const tx = { robotIaJour: { deleteMany: vi.fn(), createMany: vi.fn() } };
    const prisma = {
      $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
      robotIaJour: { deleteMany: vi.fn(async () => ({ count: 0 })) },
      contentGenConfig: { upsert: vi.fn() },
    };
    const f = vi.fn(async (_u: unknown, init: { body: string }) => {
      const jour = (JSON.parse(init.body) as { variables: { jour: string } }).variables.jour;
      const g = (statut: number, count: number) => ({
        count,
        dimensions: {
          date: jour,
          userAgent: "Mozilla/5.0 (compatible; OAI-SearchBot/1.0)",
          clientRequestPath: "/fr",
          edgeResponseStatus: statut,
        },
      });
      return reponseGraphql([g(200, 18), g(403, 2)]);
    });
    await tacheRobotsIa({
      prisma: prisma as never,
      env: ENV_OK,
      fetchFn: f as never,
      maintenant: NOW,
    });
    const arg = prisma.contentGenConfig.upsert.mock.calls[0] as unknown as [
      { where: { key: string }; update: { value: { jour: string; robots: unknown[] } } },
    ];
    expect(arg[0].where.key).toBe("robots_ia_refus");
    expect(arg[0].update.value.jour).toBe("2026-11-27");
    expect(arg[0].update.value.robots).toEqual([
      { robot: "oai-searchbot", requetes: 20, refus: 2 },
    ]);
  });
});

describe("404 par robot : dans la réponse déjà demandée", () => {
  const META = "meta-externalagent/1.1";
  const g = (date: string, chemin: string, code: number, count: number) => ({
    count,
    dimensions: {
      date,
      userAgent: META,
      clientRequestPath: chemin,
      edgeResponseStatus: code,
    },
  });
  const jouer = async (
    env: Record<string, string>,
    groupes: (jour: string) => unknown[],
  ): Promise<{ appels: number; ecrit: Record<string, unknown> | undefined }> => {
    const tx = { robotIaJour: { deleteMany: vi.fn(), createMany: vi.fn() } };
    const upsert = vi.fn();
    const f = vi.fn(async (_u: unknown, init: { body: string }) =>
      reponseGraphql(
        groupes((JSON.parse(init.body) as { variables: { jour: string } }).variables.jour),
      ),
    );
    await tacheRobotsIa({
      prisma: {
        $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
        contentGenConfig: { upsert },
      } as never,
      env: { ...ENV_OK, ...env },
      fetchFn: f as never,
      maintenant: NOW,
    });
    const appel = upsert.mock.calls.find((c) => c[0].where.key === "robots_ia_404");
    return { appels: f.mock.calls.length, ecrit: appel?.[0].update.value };
  };
  const ADMIN = { ADMIN_URL_PREFIX: "console-secrete" };

  it("garde le compte par forme d'adresse sur les trois jours, sans requête de plus", async () => {
    const r = await jouer(ADMIN, (j) => [
      g(j, "/fr/blog/a?email=x@y.fr", 404, 2),
      g(j, "/fr/console-secrete/x", 404, 1),
      g(j, "/fr", 200, 50),
    ]);
    expect(r.appels).toBe(3);
    expect(r.ecrit).toEqual({
      jours: ["2026-11-25", "2026-11-26", "2026-11-27"],
      joursIncomplets: 0,
      mesureLe: "2026-11-28T06:00:00.000Z",
      robots: [
        {
          robot: "meta-externalagent",
          total: 9,
          gabarits: [
            { gabarit: "/fr/blog/*", nombre: 6 },
            { gabarit: "/(console-admin)", nombre: 3 },
          ],
        },
      ],
    });
    expect(JSON.stringify(r.ecrit)).not.toMatch(/secrete|email|externalagent\/1/);
  });

  it("aucune 404 sur des jours lus : un vrai zéro est écrit", async () => {
    const r = await jouer(ADMIN, (j) => [g(j, "/fr", 200, 50)]);
    expect(r.ecrit).toMatchObject({ robots: [] });
  });

  it("jour tronqué : non compté et dit ; aucun jour lu : le relevé d'avant est gardé", async () => {
    const plein = (j: string) => Array.from({ length: 10_000 }, () => g(j, "/fr/x", 404, 1));
    const un = await jouer(ADMIN, (j) => (j === "2026-11-26" ? plein(j) : [g(j, "/fr/x", 404, 1)]));
    expect(un.ecrit).toMatchObject({ jours: ["2026-11-25", "2026-11-27"], joursIncomplets: 1 });
    expect((await jouer(ADMIN, plein)).ecrit).toBeUndefined();
    expect((await jouer(ADMIN, () => [])).ecrit).toBeUndefined();
  });

  it("préfixe de la console inconnu : rien n'est gardé (il ne pourrait pas être masqué)", async () => {
    expect((await jouer({}, (j) => [g(j, "/fr/x", 404, 1)])).ecrit).toBeUndefined();
  });
});

describe("fenêtre de collecte", () => {
  it("trois jours finis, le plus ancien d'abord, jamais le jour en cours (UTC)", () => {
    expect(fenetreJours(NOW())).toEqual(["2026-11-25", "2026-11-26", "2026-11-27"]);
  });
});

describe("collecte Cloudflare : « indisponible » sans jeton ou avec le stub", () => {
  it("sans jeton ou sans zone : aucun appel réseau", async () => {
    const f = vi.fn();
    for (const env of [{}, { CLOUDFLARE_API_TOKEN: "x" }, { CLOUDFLARE_ZONE_ID: "z" }]) {
      const r = await collecterRobotsCloudflare({ env, fetchFn: f as never, maintenant: NOW });
      expect(r.statut).toBe("indisponible");
    }
    expect(f).not.toHaveBeenCalled();
  });

  it("build stub : aucun appel réseau", async () => {
    const f = vi.fn();
    const r = await collecterRobotsCloudflare({
      env: { ...ENV_OK, DATABASE_URL: "postgresql://s:s@stub.invalid:5432/s" },
      fetchFn: f as never,
      maintenant: NOW,
    });
    expect(r.statut).toBe("indisponible");
    expect(f).not.toHaveBeenCalled();
  });

  it("403, erreur GraphQL, réseau en panne : « indisponible », jamais d'exception ni d'écho du corps", async () => {
    for (const rep of [
      () => Promise.resolve(new Response("secret-corps", { status: 403 })),
      () => Promise.resolve(reponseGraphql([], [{ message: "not authorized secret" }])),
      () => Promise.reject(new Error("réseau secret")),
    ]) {
      const r = await collecterRobotsCloudflare({
        env: ENV_OK,
        fetchFn: rep as never,
        maintenant: NOW,
      });
      expect(r.statut).toBe("indisponible");
      expect(JSON.stringify(r)).not.toMatch(/secret/);
    }
  });
});

describe("collecte Cloudflare : agrégat", () => {
  const gptbot = (date: string, count = 5) => ({
    count,
    dimensions: { date, userAgent: "Mozilla/5.0 GPTBot/1.2", clientRequestPath: "/fr/blog/a" },
  });

  it("une requête par jour (jeton en en-tête, zone, jour), agrège sans user-agent brut", async () => {
    const f = vi.fn(async (_u: string, init: RequestInit) => {
      const { jour } = JSON.parse(String(init.body)).variables;
      return reponseGraphql([
        gptbot(jour),
        {
          count: 9,
          dimensions: { date: jour, userAgent: "Mozilla Chrome", clientRequestPath: "/fr" },
        },
      ]);
    });
    const r = await collecterRobotsCloudflare({
      env: ENV_OK,
      fetchFn: f as never,
      maintenant: NOW,
    });
    expect(f).toHaveBeenCalledTimes(3);
    expect(r).toMatchObject({
      statut: "ok",
      jours: ["2026-11-25", "2026-11-26", "2026-11-27"],
      incomplets: 0,
    });
    if (r.statut === "ok") expect(r.lignes).toHaveLength(3);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.cloudflare.com/client/v4/graphql");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer jeton-test");
    expect(JSON.parse(String(init.body)).variables).toEqual({
      zone: "zone-test",
      jour: "2026-11-25",
    });
    expect(JSON.stringify(r)).not.toMatch(/Mozilla/);
  });

  it("fige les types de variables de la requête (zoneTag = string, jour = Date)", () => {
    expect(REQUETE_ROBOTS_CLOUDFLARE).toContain("query($zone:string,$jour:Date)");
    expect(REQUETE_ROBOTS_CLOUDFLARE).toContain("zoneTag:$zone");
    expect(REQUETE_ROBOTS_CLOUDFLARE).toContain("httpRequestsAdaptiveGroups");
  });

  it("un jour tronqué (10 000 lignes) ou vide n'est pas à remplacer", async () => {
    const f = vi.fn(async (_u: string, init: RequestInit) => {
      const { jour } = JSON.parse(String(init.body)).variables;
      if (jour === "2026-11-25")
        return reponseGraphql(Array.from({ length: 10_000 }, () => gptbot(jour)));
      if (jour === "2026-11-26") return reponseGraphql([]);
      return reponseGraphql([gptbot(jour)]);
    });
    const r = await collecterRobotsCloudflare({
      env: ENV_OK,
      fetchFn: f as never,
      maintenant: NOW,
    });
    expect(r).toMatchObject({ statut: "ok", jours: ["2026-11-27"], incomplets: 1 });
  });

  it("ignore une date hors du jour demandé ; une zone vide donne « indisponible »", async () => {
    const f = vi.fn(async () => reponseGraphql([gptbot("2020-01-01")]));
    const r = await collecterRobotsCloudflare({
      env: ENV_OK,
      fetchFn: f as never,
      maintenant: NOW,
    });
    expect(r).toMatchObject({ statut: "ok", jours: [] });
    const vide = vi.fn(
      async () => new Response(JSON.stringify({ data: { viewer: { zones: [] } } })),
    );
    const r2 = await collecterRobotsCloudflare({
      env: ENV_OK,
      fetchFn: vide as never,
      maintenant: NOW,
    });
    expect(r2.statut).toBe("indisponible");
  });
});

describe("enregistrement : jour remplacé en une transaction, rejouable", () => {
  it("supprime chaque jour demandé PUIS insère, avec les bonnes dates et les bons champs", async () => {
    const appels: Array<[string, unknown]> = [];
    const tx = {
      robotIaJour: {
        deleteMany: vi.fn(async (a: unknown) => void appels.push(["del", a])),
        createMany: vi.fn(async (a: unknown) => void appels.push(["add", a])),
      },
    };
    const prisma = { $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)) };
    await enregistrerRobotsJours(
      prisma as never,
      ["2026-11-26", "2026-11-27"],
      [
        {
          date: "2026-11-26",
          robot: "gptbot",
          famille: "entrainement",
          familleChemin: "article",
          nombre: 5,
        },
      ],
    );
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(appels.map((a) => a[0])).toEqual(["del", "del", "add"]);
    expect(appels[0]?.[1]).toEqual({ where: { date: new Date("2026-11-26T00:00:00Z") } });
    expect(appels[1]?.[1]).toEqual({ where: { date: new Date("2026-11-27T00:00:00Z") } });
    expect(appels[2]?.[1]).toEqual({
      data: [
        {
          date: new Date("2026-11-26T00:00:00Z"),
          robot: "gptbot",
          famille: "entrainement",
          familleChemin: "article",
          nombre: 5,
        },
      ],
    });
  });

  it("aucun jour à remplacer : aucune transaction", async () => {
    const prisma = { $transaction: vi.fn() };
    await enregistrerRobotsJours(prisma as never, [], []);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe("tâche robots-ia", () => {
  it("sans jeton : saute (état normal), n'écrit rien ; raison fixe remontée", async () => {
    const prisma = { $transaction: vi.fn(), robotIaJour: { deleteMany: vi.fn() } };
    const r = await tacheRobotsIa({ prisma: prisma as never, env: {}, maintenant: NOW });
    expect(r).toMatchObject({ tache: "robots-ia", issue: "saute", anormal: false });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("refus 403 : saut ANORMAL avec la raison", async () => {
    const prisma = { $transaction: vi.fn(), robotIaJour: { deleteMany: vi.fn() } };
    const f = vi.fn(async () => new Response("x", { status: 403 }));
    const r = await tacheRobotsIa({
      prisma: prisma as never,
      env: ENV_OK,
      fetchFn: f as never,
      maintenant: NOW,
    });
    expect(r).toMatchObject({ issue: "saute", anormal: true });
    expect(JSON.stringify(r)).toContain("Analytics:Read");
  });

  it("disponible : écrit, sans rien supprimer d'ancien (P-mesure-7)", async () => {
    const tx = { robotIaJour: { deleteMany: vi.fn(), createMany: vi.fn() } };
    const prisma = {
      $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
      robotIaJour: { deleteMany: vi.fn(async () => ({ count: 0 })) },
    };
    const f = vi.fn(async () => reponseGraphql([]));
    const r = await tacheRobotsIa({
      prisma: prisma as never,
      env: ENV_OK,
      fetchFn: f as never,
      maintenant: NOW,
    });
    expect(r).toMatchObject({ tache: "robots-ia", issue: "fait", lignes: 0 });
    expect(prisma.robotIaJour.deleteMany).not.toHaveBeenCalled();
  });
});
