// A5 : le traitement branché au worker passe par `avecTacheGsc`, et l'alerte de quota part même
// quand la tâche échoue (c'est justement le cas d'un quota dépassé).
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  traiter: null as null | ((j: unknown) => Promise<unknown>),
  avec: vi.fn(async (_t: string, f: () => Promise<unknown>) => f()),
  alerter: vi.fn(async () => {}),
  ingestion: vi.fn(),
}));
vi.mock("bullmq", () => ({
  Worker: class {
    constructor(_n: string, traiter: (j: unknown) => Promise<unknown>) {
      h.traiter = traiter;
    }
    on() {}
  },
}));
vi.mock("@/server/content-gen/seo/gsc-quota", async (orig) => ({
  ...(await orig<object>()),
  avecTacheGsc: h.avec,
  alerterQuotaGsc: h.alerter,
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/server/seo-pilotage/interrupteur", async (orig) => ({
  ...(await orig<object>()),
  lireModePilotage: async () => "observation",
}));
vi.mock("@/server/seo-pilotage/ingestion", () => ({ tacheIngestionGsc: h.ingestion }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));

const { startSeoPilotageWorker } = await import("../seo-pilotage-worker");

describe("worker seo-pilotage : branchement du quota Search Analytics", () => {
  beforeEach(() => {
    process.env.REDIS_URL = "redis://test:6379";
    process.env.DATABASE_URL = "postgresql://u:p@db:5432/x";
    process.env.CONTENT_PILOTAGE_SEO = "true";
    startSeoPilotageWorker();
    h.avec.mockClear();
    h.alerter.mockClear();
  });

  it("tâche réussie : comptée sous son nom, puis alerte", async () => {
    h.ingestion.mockResolvedValue({ tache: "ingestion-gsc", issue: "termine", motif: "ok" });
    await h.traiter!({ data: { tache: "ingestion-gsc" } });
    expect(h.avec).toHaveBeenCalledWith("ingestion-gsc", expect.any(Function));
    expect(h.alerter).toHaveBeenCalledOnce();
  });

  it("tâche en échec : l'alerte part quand même, l'erreur remonte", async () => {
    h.ingestion.mockRejectedValue(new Error("quota"));
    await expect(h.traiter!({ data: { tache: "ingestion-gsc" } })).rejects.toThrow("quota");
    expect(h.alerter).toHaveBeenCalledOnce();
  });
});
