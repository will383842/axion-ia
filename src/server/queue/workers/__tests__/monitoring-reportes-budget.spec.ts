// @vitest-environment node
/**
 * La surveillance applique la même déduction que l'orchestrateur : un plafond du jour pris par les
 * reportés pour budget n'est pas une « chaîne à l'arrêt ».
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";

const h = vi.hoisted(() => ({
  reportes: 0,
  upsert: vi.fn(async (_a: { where: { key: string } }) => ({})),
  processeur: null as null | ((job: Job) => Promise<void>),
}));

vi.mock("@/lib/prisma", () => {
  const reponses: Record<string, unknown> = {
    count: 0,
    findMany: [],
    findFirst: null,
    findUnique: null,
    groupBy: [],
    aggregate: { _avg: {}, _sum: {}, _count: { _all: 0 } },
    updateMany: { count: 0 },
    deleteMany: { count: 0 },
  };
  const modele = (nom: string) =>
    new Proxy(
      {},
      {
        get: (_c, methode: string) => async (a?: unknown) => {
          if (nom === "contentGenConfig" && methode === "upsert") return h.upsert(a as never);
          if (nom === "coverageCampaign" && methode === "count") return 1;
          if (nom === "contentGenJob" && methode === "findMany") {
            // La lecture des reportés est la seule à combiner deux cas par `OR`.
            const where = (a as { where?: { OR?: unknown } }).where;
            return where?.OR
              ? Array.from({ length: h.reportes }, (_, i) => ({
                  id: `r${i}`,
                  contentType: "blog_article",
                  startedAt: null,
                }))
              : [];
          }
          return reponses[methode] ?? null;
        },
      },
    );
  return { prisma: new Proxy({}, { get: (_c, nom: string) => modele(nom) }) };
});
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (cle: string) => {
    if (cle === "daily_generation_cap") return { maxPerDay: 3 };
    if (cle === "policies") return { publicationSansRelectureAutorisee: true };
    return {};
  },
}));
vi.mock("bullmq", async (original) => ({
  ...(await original<typeof import("bullmq")>()),
  Queue: vi.fn(),
  Worker: vi.fn().mockImplementation((_n: string, fn: (job: Job) => Promise<void>) => {
    h.processeur = fn;
    return { on: vi.fn(), close: vi.fn() };
  }),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/lib/redis", () => ({ redis: {} }));

import { startContentMonitoringWorker } from "../content-monitoring-worker";

async function alerteArret(): Promise<boolean> {
  startContentMonitoringWorker();
  await h.processeur!({ id: "t", data: { trigger: "cron" } } as Job);
  return h.upsert.mock.calls.some((c) => c[0].where.key === "alert_pipeline_stall");
}

describe("surveillance : « rien lancé depuis 4 h »", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-28T20:00:00Z"));
    process.env.REDIS_URL = "redis://test.invalid:6379";
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("place libre et rien de lancé : alerte", async () => {
    h.reportes = 0;
    expect(await alerteArret()).toBe(true);
  });

  it("plafond pris par les reportés pour budget : pas d'alerte", async () => {
    h.reportes = 3;
    expect(await alerteArret()).toBe(false);
  });
});
