/**
 * Défaut 531 : une mise en ligne pendant l'inspection. Le worker qui s'arrête doit le DIRE à la tâche
 * (`closing`), et la suite doit être posée une fois pour le worker suivant, même forme de job.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const crees: Array<{
  traiter: (j: unknown) => Promise<unknown>;
  options: Record<string, unknown>;
  closing?: Promise<void>;
}> = [];
vi.mock("bullmq", () => ({
  Worker: class {
    closing?: Promise<void>;
    traiter: (j: unknown) => Promise<unknown>;
    options: Record<string, unknown>;
    constructor(
      _nom: string,
      traiter: (j: unknown) => Promise<unknown>,
      options: Record<string, unknown>,
    ) {
      this.traiter = traiter;
      this.options = options;
      crees.push(this);
    }
    on() {}
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/server/seo-pilotage/ingestion", () => ({}));
vi.mock("@/server/seo-pilotage/recalcul", () => ({}));
vi.mock("@/server/seo-pilotage/geo", () => ({}));
vi.mock("@/server/content-gen/seo/gsc-quota", () => ({
  alerterQuotaGsc: async () => {},
  avecTacheGsc: (_t: string, f: () => unknown) => f(),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/server/seo-pilotage/interrupteur", async (orig) => ({
  ...(await orig<typeof import("@/server/seo-pilotage/interrupteur")>()),
  lireModePilotage: async () => "observation",
}));
const add = vi.fn(async (..._a: unknown[]) => undefined);
vi.mock("@/server/queue/queues", () => ({ seoPilotageQueue: { add } }));
const BILAN = { inspectees: 111, ecrites: 1, inchangees: 0, echecs: 0, enrichisEchecs: 0 };
vi.mock("@/server/seo-pilotage/inspection/tache", () => ({
  // Comme la vraie rotation : lit la demande d'arrêt, et s'arrête si elle est vraie.
  tacheInspection: async (d: { arretDemande?: () => boolean }) => ({
    ...BILAN,
    arret: d.arretDemande?.() ? "arret_worker" : "fini",
  }),
}));

const { startSeoPilotageWorker } = await import("../seo-pilotage-worker");
const JOB = { data: { tache: "inspection", tick: "x" } };

describe("inspection et arrêt du worker", () => {
  beforeEach(() => {
    add.mockClear();
    process.env.CONTENT_PILOTAGE_SEO = "true";
    process.env.REDIS_URL = "redis://exemple:6379";
    process.env.DATABASE_URL = "postgresql://u:p@db:5432/x";
    startSeoPilotageWorker();
    delete crees[0]!.closing;
  });

  it("worker en marche : passage complet, aucune suite posée", async () => {
    expect(await crees[0]!.traiter(JOB)).toEqual({ issue: "fait", tache: "inspection" });
    expect(add).not.toHaveBeenCalled();
  });

  it("worker qui s'arrête : une seule suite, différée, même forme de job, et pas d'échec", async () => {
    crees[0]!.closing = Promise.resolve();
    expect(await crees[0]!.traiter(JOB)).toEqual({
      issue: "fait",
      tache: "inspection",
      interrompuApres: 111,
    });
    expect(add).toHaveBeenCalledTimes(1);
    const [nom, charge, options] = add.mock.calls[0]!;
    expect(nom).toBe("inspection");
    expect(Object.keys(charge as object).sort()).toEqual(["tache", "tick"]);
    expect(options).toMatchObject({ delay: 60_000 });
  });

  it("file injoignable à l'arrêt : pas d'exception, et l'interruption est dite (défaut 1 de la 534)", async () => {
    crees[0]!.closing = Promise.resolve();
    add.mockRejectedValueOnce(new Error("Connection is closed."));
    expect(await crees[0]!.traiter(JOB)).toMatchObject({ issue: "fait", interrompuApres: 111 });
  });

  it("une suite supporte deux coupures brutales, comme la tâche planifiée ; 3 démarrages au plus", () => {
    expect(crees[0]!.options).toMatchObject({ maxStalledCount: 2, maxStartedAttempts: 3 });
  });
});
