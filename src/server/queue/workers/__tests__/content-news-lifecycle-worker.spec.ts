/**
 * Sprint S+5 P2-10 sub-agent C — Tests Vitest worker News lifecycle.
 *
 * Stratégie : mock BullMQ `Worker` ctor pour capter le processor au moment de
 * `startNewsLifecycleWorker()`, puis l'invoquer directement.
 *
 * Couvre :
 *  1. Happy path : 1 article > 90j → archive Article + revalidateContent
 *     (Fix 2026-08-15 D7 — API interne, le revalidatePath direct était un
 *     no-op silencieux en worker bg) + enqueueIndexingForTier1
 *     (lifecycleEvent='delete').
 *  2. Failure path : Article.update throw (article supprimé manuellement) →
 *     swallow + continue, indexing pas enqueué.
 *  3. Edge case : 0 article candidat archive + count > 0 candidates demote →
 *     log seulement, ni update ni indexing.
 *  4. Kill switch actif → early-return, 0 Prisma call, 0 indexing.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";

const {
  findManyMock,
  articleUpdateMock,
  articleFindManyMock,
  fauxRedis,
  countMock,
  readConfigMock,
  enqueueIndexingMock,
  revalidateContentMock,
  workerCtorMock,
  capturedProcessor,
} = vi.hoisted(() => {
  const captured: { fn: ((job: Job) => Promise<void>) | null } = { fn: null };
  return {
    findManyMock: vi.fn(),
    articleUpdateMock: vi.fn(),
    articleFindManyMock: vi.fn(),
    fauxRedis: {
      valeurs: new Map<string, string>(),
      listes: new Map<string, Map<string, string>>(),
      /** Inscriptions refusées avant que Redis revienne. */
      refus: 0,
    },
    countMock: vi.fn(),
    readConfigMock: vi.fn(),
    enqueueIndexingMock: vi.fn().mockResolvedValue(undefined),
    // Fix 2026-08-15 (D7) — le worker passe par revalidateContent ({ok,reason}).
    revalidateContentMock: vi.fn().mockResolvedValue({ ok: true }),
    workerCtorMock: vi.fn((_name: string, fn: (job: Job) => Promise<void>) => {
      captured.fn = fn;
      return {
        on: vi.fn(),
        close: vi.fn().mockResolvedValue(undefined),
      };
    }),
    capturedProcessor: captured,
  };
});

vi.mock("bullmq", () => ({
  Worker: workerCtorMock,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      findMany: findManyMock,
      count: countMock,
    },
    article: {
      update: articleUpdateMock,
      findMany: articleFindManyMock,
      findFirst: vi.fn().mockResolvedValue(null),
    },
  },
}));

vi.mock("@/lib/redis", () => {
  const liste = (cle: string) => {
    if (!fauxRedis.listes.has(cle)) fauxRedis.listes.set(cle, new Map());
    return fauxRedis.listes.get(cle)!;
  };
  return {
    redis: {
      get: async (c: string) => fauxRedis.valeurs.get(c) ?? null,
      set: async (c: string, v: string) => void fauxRedis.valeurs.set(c, v),
      expire: async () => 1,
      hgetall: async (c: string) => Object.fromEntries(liste(c)),
      hget: async (c: string, k: string) => liste(c).get(k) ?? null,
      hset: async (c: string, k: string, v: string) => void liste(c).set(k, v),
      hsetnx: async (c: string, k: string, v: string) => {
        if (fauxRedis.refus > 0) {
          fauxRedis.refus -= 1;
          throw new Error("MISCONF");
        }
        return liste(c).has(k) ? 0 : (liste(c).set(k, v), 1);
      },
      hdel: async (c: string, ...ks: string[]) =>
        void fauxRedis.listes.set(c, new Map([...liste(c)].filter(([k]) => !ks.includes(k)))),
    },
  };
});

vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: readConfigMock,
}));

vi.mock("@/server/content-gen/indexing/enqueue", () => ({
  enqueueIndexingForTier1: enqueueIndexingMock,
}));

vi.mock("@/server/content-gen/shared/revalidate-content", () => ({
  revalidateContent: revalidateContentMock,
}));

async function getProcessor(): Promise<(job: Job) => Promise<void>> {
  vi.resetModules();
  capturedProcessor.fn = null;
  process.env.REDIS_URL = "redis://test:6379";
  const mod = await import("../content-news-lifecycle-worker");
  mod.startNewsLifecycleWorker();
  if (!capturedProcessor.fn) throw new Error("processor not captured");
  return capturedProcessor.fn;
}

function fakeJob(): Job<{ readonly trigger: string }> {
  return { data: { trigger: "cron" }, id: "nlc-1" } as unknown as Job<{ readonly trigger: string }>;
}

// Timeout 15s (vs default 5s) — chaque test re-importe le module via
// `vi.resetModules()` + `await import(...)` ce qui coûte ~2.8s sur Windows
// (vitest setup + transform + environment ~7s ammortis sur 4 tests). Sous
// charge système (run full vitest // forks), test 1 peut dépasser 5s.
// Fix post-audit Sprint v7 — la vraie limite vient de l'init module pas du worker.
describe(
  "content-news-lifecycle-worker — Sprint S+5 P2-10 sub-agent C",
  { timeout: 15_000 },
  () => {
    beforeEach(() => {
      fauxRedis.valeurs.clear();
      fauxRedis.listes.clear();
      fauxRedis.refus = 0;
      process.env.INDEXNOW_KEY = "k".repeat(32);
      delete process.env.BING_WMT_API_KEY;
      findManyMock.mockReset();
      articleUpdateMock.mockReset();
      articleFindManyMock.mockReset();
      articleFindManyMock.mockResolvedValue([]);
      countMock.mockReset();
      readConfigMock.mockReset();
      readConfigMock.mockResolvedValue({ active: false });
      enqueueIndexingMock.mockClear();
      revalidateContentMock.mockClear();
      revalidateContentMock.mockResolvedValue({ ok: true });
      workerCtorMock.mockClear();
    });

    it("happy path — 1 article > 90j → archive + revalidate + enqueueIndexing delete", async () => {
      // ContentGenConfig: settings default (kill_switch + news_lifecycle)
      readConfigMock.mockImplementation(async (key: string, defaultValue: unknown) => {
        if (key === "kill_switch") return { active: false };
        if (key === "news_lifecycle") return defaultValue;
        return defaultValue;
      });
      findManyMock.mockResolvedValue([{ id: "cg-job-old-1", outputBlogPostId: "article-old-1" }]);
      articleUpdateMock.mockResolvedValue({
        id: "article-old-1",
        translations: [{ slug: "audit-rgpd-2024" }],
      });
      countMock.mockResolvedValue(3); // 3 candidates demote tier-2

      const processor = await getProcessor();
      await processor(fakeJob());

      expect(articleUpdateMock).toHaveBeenCalledTimes(1);
      const updateArg = articleUpdateMock.mock.calls[0]?.[0] as {
        where: { id: string };
        data: { status: string; indexationTier: string };
      };
      expect(updateArg.where.id).toBe("article-old-1");
      expect(updateArg.data.status).toBe("archived");
      expect(updateArg.data.indexationTier).toBe("tier_3_noindex_nofollow");

      // Fix 2026-08-15 (D7) — revalidation EN LOT via l'API interne : page
      // archivée + sitemaps + index actualités dans un seul POST.
      expect(revalidateContentMock).toHaveBeenCalledTimes(1);
      const [revalInput] = revalidateContentMock.mock.calls[0] as [{ paths: string[] }];
      expect(revalInput.paths).toContain("/fr/actualites/audit-rgpd-2024");
      expect(revalInput.paths).toContain("/sitemap-news.xml");
      expect(revalInput.paths).toContain("/fr/actualites");
      expect(enqueueIndexingMock).toHaveBeenCalledTimes(1);
      const enqArg = enqueueIndexingMock.mock.calls[0]?.[0] as {
        articleId: string;
        slug: string;
        lifecycleEvent: string;
      };
      expect(enqArg.articleId).toBe("article-old-1");
      expect(enqArg.slug).toBe("audit-rgpd-2024");
      expect(enqArg.lifecycleEvent).toBe("delete");
    });

    it("failure path — Article.update throw (article supprimé) → swallow, pas d'indexing", async () => {
      readConfigMock.mockImplementation(async (key: string, defaultValue: unknown) => {
        if (key === "kill_switch") return { active: false };
        if (key === "news_lifecycle") return defaultValue;
        return defaultValue;
      });
      findManyMock.mockResolvedValue([{ id: "cg-job-ghost", outputBlogPostId: "article-ghost" }]);
      articleUpdateMock.mockRejectedValue(new Error("Record not found"));
      countMock.mockResolvedValue(0);

      const processor = await getProcessor();
      // Doit ne pas throw (swallow caché)
      await expect(processor(fakeJob())).resolves.toBeUndefined();

      expect(articleUpdateMock).toHaveBeenCalledTimes(1);
      expect(enqueueIndexingMock).not.toHaveBeenCalled();
    });

    it("edge case — 0 article à archiver, N candidates demote → log seulement", async () => {
      readConfigMock.mockImplementation(async (key: string, defaultValue: unknown) => {
        if (key === "kill_switch") return { active: false };
        if (key === "news_lifecycle") return defaultValue;
        return defaultValue;
      });
      findManyMock.mockResolvedValue([]);
      countMock.mockResolvedValue(7);

      const processor = await getProcessor();
      await processor(fakeJob());

      expect(articleUpdateMock).not.toHaveBeenCalled();
      expect(enqueueIndexingMock).not.toHaveBeenCalled();
      // Pas d'archives → pas de revalidate sitemap-news global
      expect(revalidateContentMock).not.toHaveBeenCalled();
      // count appelé pour demote candidates
      expect(countMock).toHaveBeenCalledTimes(1);
    });

    it("🔴 enquête Bing 25/12 — déjà archivé : ni réécriture, ni revalidation, ni nouveau signalement", async () => {
      // Le job reste `published` après l'archivage : la même sélection revient chaque jour, et chaque
      // article déjà archivé repartait vers Bing, sur un quota de 100 adresses par jour.
      readConfigMock.mockImplementation(async (_cle: string, defaut: unknown) => defaut);
      const jobs = Array.from({ length: 120 }, (_, i) => ({
        id: `j${i}`,
        outputBlogPostId: `a${i}`,
      }));
      findManyMock.mockResolvedValue(jobs);
      countMock.mockResolvedValue(0);
      const archives = new Set<string>();
      articleFindManyMock.mockImplementation(
        async (q: { where: { id?: { in: string[] }; status: string } }) => {
          expect(q.where.status).toBe("archived");
          if (!q.where.id) return []; // relecture depuis le repère : couverte plus bas
          return q.where.id.in.filter((id) => archives.has(id)).map((id) => ({ id }));
        },
      );
      articleUpdateMock.mockImplementation(async (q: { where: { id: string } }) => {
        archives.add(q.where.id);
        return { id: q.where.id, translations: [{ slug: q.where.id }] };
      });

      const processor = await getProcessor();
      await processor(fakeJob()); // jour 1 : le vrai archivage
      expect(enqueueIndexingMock).toHaveBeenCalledTimes(120);
      // Cloudflare ne purge que 30 adresses par appel : 120 pages en 5 lots, index compris.
      const lots = revalidateContentMock.mock.calls.map((c) => (c[0] as { paths: string[] }).paths);
      expect(lots.map((l) => l.length)).toEqual([30, 30, 30, 30, 15]);
      fauxRedis.listes.get("actualites:rattrapage:signaux")!.clear(); // acceptés par les deux moteurs
      await processor(fakeJob()); // jour 2 : rien de neuf
      expect(enqueueIndexingMock).toHaveBeenCalledTimes(120);
      expect(articleUpdateMock).toHaveBeenCalledTimes(120);
      expect(revalidateContentMock).toHaveBeenCalledTimes(5);
    });

    it("purge en échec : reprise au passage suivant, cinq fois au plus", async () => {
      readConfigMock.mockImplementation(async (_cle: string, defaut: unknown) => defaut);
      findManyMock
        .mockResolvedValueOnce([{ id: "j", outputBlogPostId: "a" }])
        .mockResolvedValue([]);
      articleUpdateMock.mockResolvedValue({ id: "a", translations: [{ slug: "s" }] });
      revalidateContentMock.mockResolvedValue({ ok: false, reason: "http_500" });
      const processor = await getProcessor();
      for (let jour = 1; jour <= 8; jour += 1) await processor(fakeJob());
      expect(revalidateContentMock).toHaveBeenCalledTimes(5);
    });

    it("signalement non confirmé : remis en file au passage suivant, avec sa purge déjà faite", async () => {
      readConfigMock.mockImplementation(async (_cle: string, defaut: unknown) => defaut);
      findManyMock
        .mockResolvedValueOnce([{ id: "j", outputBlogPostId: "a" }])
        .mockResolvedValue([]);
      articleUpdateMock.mockResolvedValue({ id: "a", translations: [{ slug: "s" }] });
      const processor = await getProcessor();
      await processor(fakeJob());
      await processor(fakeJob());
      expect(enqueueIndexingMock).toHaveBeenCalledTimes(2);
      expect(revalidateContentMock).toHaveBeenCalledTimes(1);
    });

    it("rien n'est signalé sans être inscrit : Redis refuse l'écriture, la page est purgée seulement", async () => {
      readConfigMock.mockImplementation(async (_cle: string, defaut: unknown) => defaut);
      findManyMock.mockResolvedValue([{ id: "j", outputBlogPostId: "a" }]);
      articleUpdateMock.mockResolvedValue({ id: "a", translations: [{ slug: "s" }] });
      const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);
      fauxRedis.refus = Number.POSITIVE_INFINITY;
      const processor = await getProcessor();
      await processor(fakeJob());
      expect(revalidateContentMock).toHaveBeenCalledTimes(1);
      expect(enqueueIndexingMock).not.toHaveBeenCalled();
      expect(erreur).toHaveBeenCalledWith(expect.stringContaining("signalements repris"));
      erreur.mockRestore();
    });

    it("Redis revenu après la purge : inscrit au second essai, donc signalé", async () => {
      readConfigMock.mockImplementation(async (_cle: string, defaut: unknown) => defaut);
      findManyMock.mockResolvedValue([{ id: "j", outputBlogPostId: "a" }]);
      articleUpdateMock.mockResolvedValue({ id: "a", translations: [{ slug: "s" }] });
      // Une ligne de signalement et une de purge : la première inscription échoue en entier.
      fauxRedis.refus = 2;
      const processor = await getProcessor();
      await processor(fakeJob());
      expect(fauxRedis.listes.get("actualites:rattrapage:signaux")!.size).toBe(1);
      expect(enqueueIndexingMock).toHaveBeenCalledTimes(1);
    });

    it("processus tué après l'archivage : retrouvé en base depuis le repère", async () => {
      readConfigMock.mockImplementation(async (_cle: string, defaut: unknown) => defaut);
      fauxRedis.valeurs.set("actualites:rattrapage:repere", "2026-12-24T05:00:00.000Z");
      findManyMock.mockImplementation(async (q: { where: { outputBlogPostId?: unknown } }) =>
        q.where.outputBlogPostId ? [{ outputBlogPostId: "perdu" }] : [],
      );
      const updatedAt = new Date("2026-12-24T05:00:09.000Z");
      articleFindManyMock.mockResolvedValue([
        { id: "perdu", updatedAt, translations: [{ slug: "perdu" }] },
        { id: "archive-a-la-main", updatedAt, translations: [{ slug: "autre" }] },
      ]);
      const processor = await getProcessor();
      await processor(fakeJob());
      expect(enqueueIndexingMock.mock.calls.map((c) => (c[0] as { slug: string }).slug)).toEqual([
        "perdu",
      ]);
      expect(fauxRedis.valeurs.get("actualites:rattrapage:repere")).toBe(
        "2026-12-24T05:00:09.001Z",
      );
    });

    it("kill switch actif → early-return, 0 Prisma call, 0 indexing", async () => {
      readConfigMock.mockResolvedValue({ active: true });

      const processor = await getProcessor();
      await processor(fakeJob());

      expect(findManyMock).not.toHaveBeenCalled();
      expect(articleUpdateMock).not.toHaveBeenCalled();
      expect(countMock).not.toHaveBeenCalled();
      expect(enqueueIndexingMock).not.toHaveBeenCalled();
    });
  },
);
