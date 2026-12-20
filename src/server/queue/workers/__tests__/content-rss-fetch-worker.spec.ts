/**
 * Sprint S+5 P2-10 sub-agent C — Tests Vitest worker RSS fetch.
 *
 * Stratégie : mock BullMQ `Worker` constructor pour capter le callback
 * `processJob` au moment de `startRssFetchWorker()`, puis l'invoquer
 * directement avec un job factice. Toutes les deps externes (Prisma,
 * ssrfSafeFetch, ContentGenConfig, feed-parser, BullMQ Queue) sont mockées.
 *
 * Couvre :
 *  1. Happy path : 1 source RSS + 1 item nouveau → 1 ContentGenJob créé +
 *     1 enqueue content-gen + write seen hashes.
 *  2. Failure path : provider DB échoue à la création ContentGenJob →
 *     warn + skip item, pas d'enqueue.
 *  3. Edge case : flux RSS vide → 0 enqueue, écrit le snapshot seen vide.
 *  4. Kill switch actif → early-return, aucun fetch, aucune mutation.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";

// ─── Hoisted mocks ─────────────────────────────────────────────────────────

const {
  contentGenJobCreateMock,
  ssrfFetchMock,
  parseFeedMock,
  readConfigMock,
  writeConfigMock,
  queueAddMock,
  workerCtorMock,
  capturedProcessor,
  countMock,
  redisSetMock,
  redisGetMock,
  redisDelMock,
} = vi.hoisted(() => {
  const captured: { fn: ((job: Job) => Promise<void>) | null } = { fn: null };
  return {
    contentGenJobCreateMock: vi.fn(),
    ssrfFetchMock: vi.fn(),
    parseFeedMock: vi.fn(),
    readConfigMock: vi.fn(),
    writeConfigMock: vi.fn().mockResolvedValue(undefined),
    queueAddMock: vi.fn().mockResolvedValue({ id: "queued-job" }),
    workerCtorMock: vi.fn((_name: string, fn: (job: Job) => Promise<void>) => {
      captured.fn = fn;
      return {
        on: vi.fn(),
        close: vi.fn().mockResolvedValue(undefined),
      };
    }),
    capturedProcessor: captured,
    countMock: vi.fn(),
    redisSetMock: vi.fn(),
    redisGetMock: vi.fn(),
    redisDelMock: vi.fn(),
  };
});

vi.mock("bullmq", () => ({
  Queue: vi.fn(() => ({ add: queueAddMock, close: vi.fn().mockResolvedValue(undefined) })),
  Worker: workerCtorMock,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      create: contentGenJobCreateMock,
      // Cap journalier news RSS (2026-06-14) : le worker compte les jobs du jour.
      findMany: countMock,
    },
    // S+5 P2-3 — primary source DB-backed (RssSource table) avec fallback
    // ContentGenConfig.rss_sources. On retourne [] ici pour forcer le fallback
    // legacy testé par les fixtures readConfigMock ci-dessous.
    rssSource: {
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockResolvedValue({}),
    },
  },
}));

// Verrou de passage (R1) : un second passage simultané ne doit pas compter en même temps.
vi.mock("@/lib/redis", () => ({
  redis: { set: redisSetMock, get: redisGetMock, del: redisDelMock },
}));

vi.mock("@/lib/ssrf-safe-fetch", () => ({
  ssrfSafeFetch: ssrfFetchMock,
}));

vi.mock("@/server/queue/lib/feed-parser", () => ({
  parseFeed: parseFeedMock,
}));

vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: readConfigMock,
}));

// L'écriture passe par `config-store` (module nu) et non par la Server Action
// `_settings`, dont le guard admin throw hors requête HTTP (bug `headers` 2026-07-16).
vi.mock("@/server/content-gen/config-store", () => ({
  persistContentGenConfig: writeConfigMock,
}));

vi.mock("@/server/queue/lib/sentry-worker", () => ({
  captureWorkerError: vi.fn(),
}));

// ─── Helpers ───────────────────────────────────────────────────────────────

async function getProcessor(): Promise<(job: Job) => Promise<void>> {
  // Reset module cache to force re-init of the singleton worker.
  vi.resetModules();
  capturedProcessor.fn = null;
  process.env.REDIS_URL = "redis://test:6379";
  const mod = await import("../content-rss-fetch-worker");
  mod.startRssFetchWorker();
  if (!capturedProcessor.fn) throw new Error("processor not captured");
  return capturedProcessor.fn;
}

function fakeJob(): Job<{ readonly trigger: string }> {
  return { data: { trigger: "cron" }, id: "job-1" } as unknown as Job<{ readonly trigger: string }>;
}

const SOURCE = {
  url: "https://blog.example.com/rss",
  name: "Example Blog",
  tags: ["ia"],
  pollIntervalMin: 60,
  autoPublish: false,
  enabled: true,
};

function item(id: string, title: string, ageMs: number) {
  return {
    id,
    title,
    link: `https://x/${id}`,
    summary: "s",
    published: new Date(Date.now() - ageMs),
  };
}

function titresCrees(): string[] {
  return contentGenJobCreateMock.mock.calls.map(
    (c) => (c[0] as { data: { inputPayload: { rssTitle: string } } }).data.inputPayload.rssTitle,
  );
}

function configurer(policies: Record<string, unknown>): void {
  readConfigMock.mockImplementation(async (key: string, defaultValue: unknown) => {
    if (key === "kill_switch") return { active: false };
    if (key === "policies") return policies;
    if (key === "rss_sources") return [SOURCE];
    if (key === "rss_items_seen") return [];
    return defaultValue;
  });
  ssrfFetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => "<rss/>" });
  parseFeedMock.mockReturnValue([]);
  let n = 0;
  contentGenJobCreateMock.mockImplementation(async () => ({ id: `cg-${++n}` }));
}

/** Compte du jour = `jour`, compte sur 7 jours glissants = `semaine` (la fenêtre la plus large). */
function compter(jour: number, semaine: number): void {
  const maintenant = new Date();
  const ancien = new Date(Date.now() - 3 * 86_400_000);
  const lignes = [
    ...Array.from({ length: jour }, () => ({ createdAt: maintenant, inputPayload: {} })),
    ...Array.from({ length: Math.max(0, semaine - jour) }, () => ({
      createdAt: ancien,
      inputPayload: null,
    })),
  ];
  countMock.mockResolvedValue(lignes);
}

// ─── Tests ─────────────────────────────────────────────────────────────────

describe("content-rss-fetch-worker — Sprint S+5 P2-10 sub-agent C", () => {
  beforeEach(() => {
    contentGenJobCreateMock.mockReset();
    ssrfFetchMock.mockReset();
    parseFeedMock.mockReset();
    readConfigMock.mockReset();
    writeConfigMock.mockClear();
    queueAddMock.mockClear();
    workerCtorMock.mockClear();
    countMock.mockReset();
    countMock.mockResolvedValue([]);
    redisSetMock.mockReset();
    redisSetMock.mockResolvedValue("OK");
    redisGetMock.mockReset();
    redisGetMock.mockImplementation(async () => redisSetMock.mock.calls[0]?.[1] ?? null);
    redisDelMock.mockReset();
    redisDelMock.mockResolvedValue(1);
  });

  it("happy path — 1 source + 1 item nouveau → 1 ContentGenJob + 1 enqueue content-gen", async () => {
    readConfigMock.mockImplementation(async (key: string, defaultValue: unknown) => {
      if (key === "kill_switch") return { active: false };
      if (key === "rss_sources") {
        return [
          {
            url: "https://blog.example.com/rss",
            name: "Example Blog",
            tags: ["audit", "ia"],
            pollIntervalMin: 60,
            autoPublish: false,
            enabled: true,
          },
        ];
      }
      if (key === "rss_items_seen") return [];
      return defaultValue;
    });
    ssrfFetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => "<rss>...</rss>" });
    parseFeedMock.mockReturnValue([
      {
        id: "guid-001",
        title: "Facture électronique obligatoire et IA : ce qui change pour les PME",
        link: "https://blog.example.com/audit-ia",
        summary: "Une obligation légale à anticiper pour la facturation",
        // Date récente (fenêtre de fraîcheur rssMaxAgeDays) → l'item est traité.
        published: new Date(Date.now() - 60 * 60 * 1000),
      },
    ]);
    contentGenJobCreateMock.mockResolvedValue({ id: "cg-job-42" });

    const processor = await getProcessor();
    await processor(fakeJob());

    expect(contentGenJobCreateMock).toHaveBeenCalledTimes(1);
    const createArg = contentGenJobCreateMock.mock.calls[0]?.[0] as {
      data: { idempotencyKey: string; contentType: string; inputPayload: { rssTitle: string } };
    };
    expect(createArg.data.contentType).toBe("blog_from_rss");
    expect(createArg.data.idempotencyKey).toMatch(/^rss-[a-f0-9]{16}$/);
    expect(createArg.data.inputPayload.rssTitle).toBe(
      "Facture électronique obligatoire et IA : ce qui change pour les PME",
    );

    expect(queueAddMock).toHaveBeenCalledTimes(1);
    expect(queueAddMock.mock.calls[0]?.[0]).toBe("blog_from_rss");

    expect(writeConfigMock).toHaveBeenCalledTimes(1);
    const seenWrite = writeConfigMock.mock.calls[0];
    expect(seenWrite?.[0]).toBe("rss_items_seen");
    expect((seenWrite?.[1] as readonly string[]).length).toBe(1);
  });

  it("cap + fraîcheur — 4 items (1 périmé), budget 1 → 1 créé (le + récent à score égal), périmé abandonné", async () => {
    readConfigMock.mockImplementation(async (key: string, defaultValue: unknown) => {
      if (key === "kill_switch") return { active: false };
      if (key === "policies") return { rssMaxPerDay: 2, rssMaxAgeDays: 3 };
      if (key === "rss_sources") return [SOURCE];
      if (key === "rss_items_seen") return [];
      return defaultValue;
    });
    ssrfFetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => "<rss>...</rss>" });
    const H = 60 * 60 * 1000;
    parseFeedMock.mockReturnValue([
      item("g1", "IA — obligation PME plus récente", 1 * H),
      item("g2", "IA — obligation PME : formation des salariés", 5 * H),
      item("g3", "IA — obligation PME dans le bâtiment", 20 * H),
      item("g4", "IA — obligation PME périmée", 10 * 24 * H),
    ]);
    let n = 0;
    contentGenJobCreateMock.mockImplementation(async () => ({ id: `cg-${++n}` }));

    const processor = await getProcessor();
    await processor(fakeJob());

    // Au plus 1 par jour, même avec rssMaxPerDay=2 ; périmé (10 j > 3 j) jamais créé.
    expect(titresCrees()).toEqual(["IA — obligation PME plus récente"]);
    // Créé + périmé consommés ; les 2 autres restent non vus.
    expect((writeConfigMock.mock.calls[0]?.[1] as readonly string[]).length).toBe(2);
  });

  it("failure path — DB insert ContentGenJob échoue → warn + skip, pas d'enqueue", async () => {
    readConfigMock.mockImplementation(async (key: string, defaultValue: unknown) => {
      if (key === "kill_switch") return { active: false };
      if (key === "rss_sources") {
        return [
          {
            url: "https://blog.example.com/rss",
            name: "Example Blog",
            tags: ["formation"],
            pollIntervalMin: 60,
            autoPublish: false,
            enabled: true,
          },
        ];
      }
      if (key === "rss_items_seen") return [];
      return defaultValue;
    });
    ssrfFetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => "<rss/>" });
    parseFeedMock.mockReturnValue([
      {
        id: "guid-002",
        title: "IA et facturation électronique obligatoire pour les avocats",
        link: "https://blog.example.com/formation",
        summary: "Une obligation de conformité",
      },
    ]);
    contentGenJobCreateMock.mockRejectedValue(new Error("DB connection lost"));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    const processor = await getProcessor();
    await processor(fakeJob());

    expect(contentGenJobCreateMock).toHaveBeenCalledTimes(1);
    expect(queueAddMock).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it("edge case — flux RSS vide → 0 enqueue, snapshot seen écrit (vide)", async () => {
    readConfigMock.mockImplementation(async (key: string, defaultValue: unknown) => {
      if (key === "kill_switch") return { active: false };
      if (key === "rss_sources") {
        return [
          {
            url: "https://empty.example.com/rss",
            name: "Empty Source",
            tags: ["implementations"],
            pollIntervalMin: 60,
            autoPublish: false,
            enabled: true,
          },
        ];
      }
      if (key === "rss_items_seen") return [];
      return defaultValue;
    });
    ssrfFetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => "<rss/>" });
    parseFeedMock.mockReturnValue([]);

    const processor = await getProcessor();
    await processor(fakeJob());

    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
    expect(queueAddMock).not.toHaveBeenCalled();
    expect(writeConfigMock).toHaveBeenCalledTimes(1);
    expect((writeConfigMock.mock.calls[0]?.[1] as readonly string[]).length).toBe(0);
  });

  it("kill switch actif → early-return, 0 fetch, 0 mutation", async () => {
    readConfigMock.mockImplementation(async (key: string) => {
      if (key === "kill_switch") return { active: true };
      return [];
    });

    const processor = await getProcessor();
    await processor(fakeJob());

    expect(ssrfFetchMock).not.toHaveBeenCalled();
    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
    expect(queueAddMock).not.toHaveBeenCalled();
    expect(writeConfigMock).not.toHaveBeenCalled();
  });

  it("filtre thématique — item hors-sujet d'un flux généraliste (verticale null) écarté, item IA gardé", async () => {
    readConfigMock.mockImplementation(async (key: string, defaultValue: unknown) => {
      if (key === "kill_switch") return { active: false };
      if (key === "policies") return { rssMaxPerDay: 10, rssMaxAgeDays: 3 };
      if (key === "rss_sources") {
        return [
          {
            url: "https://generaliste.example.com/rss",
            name: "Généraliste Éco",
            tags: [],
            pollIntervalMin: 60,
            autoPublish: false,
            enabled: true,
            // verticale absent (null) → flux généraliste → filtre thématique IA actif.
          },
        ];
      }
      if (key === "rss_items_seen") return [];
      return defaultValue;
    });
    ssrfFetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => "<rss/>" });
    const H = 60 * 60 * 1000;
    parseFeedMock.mockReturnValue([
      {
        id: "ai",
        title: "OpenAI dévoile un ChatGPT gratuit pour les PME",
        link: "https://x/ai",
        summary: "une avancée en intelligence artificielle générative",
        published: new Date(Date.now() - 1 * H),
      },
      {
        id: "off",
        title: "Incendie dans les Pyrénées-Orientales",
        link: "https://x/off",
        summary: "près de 3 000 hectares brûlés, pompiers mobilisés",
        published: new Date(Date.now() - 1 * H),
      },
    ]);
    let n = 0;
    contentGenJobCreateMock.mockImplementation(async () => ({ id: `cg-${++n}` }));

    const processor = await getProcessor();
    await processor(fakeJob());

    // Seul l'item IA est généré ; le feu de forêt (hors-sujet) est écarté en amont.
    expect(contentGenJobCreateMock).toHaveBeenCalledTimes(1);
    const onlyTitle = (
      contentGenJobCreateMock.mock.calls[0]?.[0] as {
        data: { inputPayload: { rssTitle: string } };
      }
    ).data.inputPayload.rssTitle;
    expect(onlyTitle).toBe("OpenAI dévoile un ChatGPT gratuit pour les PME");
  });
});

describe("content-rss-fetch-worker — R1 actualités par semaine", () => {
  const H = 60 * 60 * 1000;
  beforeEach(() => {
    contentGenJobCreateMock.mockReset();
    ssrfFetchMock.mockReset();
    parseFeedMock.mockReset();
    readConfigMock.mockReset();
    writeConfigMock.mockClear();
    queueAddMock.mockClear();
    countMock.mockReset();
    countMock.mockResolvedValue([]);
    redisSetMock.mockReset();
    redisSetMock.mockResolvedValue("OK");
    redisGetMock.mockReset();
    redisGetMock.mockImplementation(async () => redisSetMock.mock.calls[0]?.[1] ?? null);
    redisDelMock.mockReset();
    redisDelMock.mockResolvedValue(1);
  });

  it("5 jobs déjà créés sur 7 jours (défaut 5/semaine) → 0 créé", async () => {
    configurer({});
    compter(0, 5);
    parseFeedMock.mockReturnValue([item("a", "IA : facture électronique obligatoire PME", 1 * H)]);
    await (
      await getProcessor()
    )(fakeJob());
    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
    expect(queueAddMock).not.toHaveBeenCalled();
  });

  it("les jobs en échec comptent ; seul « cancelled » SANS coût est écarté du comptage", async () => {
    configurer({ rssMaxPerWeek: 2 });
    compter(0, 2); // 2 jobs, dont des échecs : le quota reste fermé
    parseFeedMock.mockReturnValue([item("a", "IA : facture électronique obligatoire PME", 1 * H)]);
    await (
      await getProcessor()
    )(fakeJob());
    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
    expect(countMock).toHaveBeenCalled();
    for (const appel of countMock.mock.calls) {
      const where = (appel[0] as { where: Record<string, unknown> }).where;
      expect(where.contentType).toBe("blog_from_rss");
      // `failed` et « annulé après une dépense » restent comptés : le quota ne se rouvre pas.
      expect(where.status).toBeUndefined();
      expect(where.NOT).toEqual({
        status: "cancelled",
        OR: [{ costUsd: null }, { costUsd: 0 }],
      });
    }
  });

  it("1 job sur 7 jours, réglage 2 → 1 créé", async () => {
    configurer({ rssMaxPerWeek: 2 });
    compter(0, 1);
    parseFeedMock.mockReturnValue([
      item("a", "IA : facture électronique obligatoire PME", 1 * H),
      item("b", "IA : subvention France Num pour les PME", 2 * H),
    ]);
    await (
      await getProcessor()
    )(fakeJob());
    expect(contentGenJobCreateMock).toHaveBeenCalledTimes(1);
  });

  it("déjà 1 actualité aujourd'hui → 0 créé (au plus 1 par jour)", async () => {
    configurer({ rssMaxPerDay: 5, rssMaxPerWeek: 7 });
    compter(1, 1);
    parseFeedMock.mockReturnValue([item("a", "IA : facture électronique obligatoire PME", 1 * H)]);
    await (
      await getProcessor()
    )(fakeJob());
    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
  });

  it("obligation ancienne choisie avant levée de fonds récente (et avant utile moins fort)", async () => {
    configurer({ rssMaxPerWeek: 2 });
    parseFeedMock.mockReturnValue([
      item("levee", "Une start-up IA lève 200 millions de dollars en levée de fonds", 0.1 * H),
      item("prix", "ChatGPT : le prix de l'abonnement baisse", 1 * H),
      item(
        "oblig",
        "IA et facture électronique : une obligation pour toutes les PME dès septembre",
        48 * H,
      ),
    ]);
    await (
      await getProcessor()
    )(fakeJob());
    expect(titresCrees()).toEqual([
      "IA et facture électronique : une obligation pour toutes les PME dès septembre",
    ]);
  });

  it("tout sous le seuil → 0 créé, les articles sont marqués vus", async () => {
    configurer({ rssMaxPerWeek: 7 });
    parseFeedMock.mockReturnValue([
      item("a", "IA : une start-up lève 50 millions (levée de fonds)", 1 * H),
      item("b", "New chip from Nvidia boosts GPU benchmarks", 2 * H),
    ]);
    await (
      await getProcessor()
    )(fakeJob());
    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
    expect((writeConfigMock.mock.calls[0]?.[1] as readonly string[]).length).toBe(2);
  });

  it("comptage en erreur → passage sauté, rien créé ni marqué vu", async () => {
    configurer({});
    countMock.mockRejectedValue(new Error("DB down"));
    parseFeedMock.mockReturnValue([item("a", "IA : facture électronique obligatoire PME", 1 * H)]);
    await (
      await getProcessor()
    )(fakeJob());
    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
    expect(writeConfigMock).not.toHaveBeenCalled();
  });

  it("pause : rssMaxPerWeek=0 → rien créé, aucun flux lu", async () => {
    configurer({ rssMaxPerWeek: 0 });
    await (
      await getProcessor()
    )(fakeJob());
    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
    expect(ssrfFetchMock).not.toHaveBeenCalled();
  });

  it("pause : rssMaxPerDay=0 → rien créé, aucun flux lu", async () => {
    configurer({ rssMaxPerDay: 0, rssMaxPerWeek: 7 });
    await (
      await getProcessor()
    )(fakeJob());
    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
    expect(ssrfFetchMock).not.toHaveBeenCalled();
  });

  it("verrou déjà pris par un autre passage → sauté sans compter", async () => {
    configurer({});
    redisSetMock.mockResolvedValue(null);
    parseFeedMock.mockReturnValue([item("a", "IA : facture électronique obligatoire PME", 1 * H)]);
    await (
      await getProcessor()
    )(fakeJob());
    expect(countMock).not.toHaveBeenCalled();
    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
  });

  it("Redis indisponible → passage sauté (fail-safe)", async () => {
    configurer({});
    redisSetMock.mockRejectedValue(new Error("redis down"));
    await (
      await getProcessor()
    )(fakeJob());
    expect(countMock).not.toHaveBeenCalled();
    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
  });

  it("le verrou est relâché en fin de passage", async () => {
    configurer({});
    parseFeedMock.mockReturnValue([]);
    await (
      await getProcessor()
    )(fakeJob());
    expect(redisSetMock.mock.calls[0]?.[0]).toBe("verrou:rss-fetch");
    expect(redisDelMock).toHaveBeenCalledWith("verrou:rss-fetch");
  });
});

describe("content-rss-fetch-worker — comptage des actualités lancées autrement", () => {
  const H = 60 * 60 * 1000;
  beforeEach(() => {
    contentGenJobCreateMock.mockReset();
    contentGenJobCreateMock.mockResolvedValue({ id: "cg-1" });
    ssrfFetchMock.mockReset();
    parseFeedMock.mockReset();
    readConfigMock.mockReset();
    writeConfigMock.mockClear();
    queueAddMock.mockClear();
    countMock.mockReset();
    redisSetMock.mockReset();
    redisSetMock.mockResolvedValue("OK");
    redisGetMock.mockReset();
    redisGetMock.mockImplementation(async () => redisSetMock.mock.calls[0]?.[1] ?? null);
    redisDelMock.mockReset();
    redisDelMock.mockResolvedValue(1);
  });
  const maintenant = () => new Date();
  async function passage(): Promise<void> {
    parseFeedMock.mockReturnValue([item("a", "IA : facture électronique obligatoire PME", 1 * H)]);
    await (
      await getProcessor()
    )(fakeJob());
  }

  it("la requête ne filtre plus sur la clé « rss- » (actualités manuelles et de campagne comptées)", async () => {
    configurer({ rssMaxPerWeek: 7 });
    countMock.mockResolvedValue([]);
    await passage();
    const where = (countMock.mock.calls[0]?.[0] as { where: Record<string, unknown> }).where;
    expect(where).not.toHaveProperty("idempotencyKey");
  });

  it("2 actualités lancées à la main (clé sans « rss- », payload NULL) ferment le quota de 2", async () => {
    configurer({ rssMaxPerWeek: 2 });
    countMock.mockResolvedValue([
      { createdAt: maintenant(), inputPayload: null },
      { createdAt: maintenant(), inputPayload: {} },
    ]);
    await passage();
    expect(contentGenJobCreateMock).not.toHaveBeenCalled();
  });

  it("les régénérations (refreshArticleId) ne comptent pas", async () => {
    configurer({ rssMaxPerWeek: 2 });
    countMock.mockResolvedValue([
      { createdAt: maintenant(), inputPayload: { refreshArticleId: "a1" } },
      { createdAt: maintenant(), inputPayload: { refreshArticleId: "a2" } },
    ]);
    await passage();
    expect(contentGenJobCreateMock).toHaveBeenCalledTimes(1);
  });
});
