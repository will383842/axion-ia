/**
 * Dernière vérification du worker : campagne arrêtée = aucun appel payant, ni base de
 * connaissances ni réservation.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const etat = {
    processeur: undefined as undefined | ((job: unknown) => Promise<unknown>),
    job: {} as Record<string, unknown>,
    campagne: {} as Record<string, unknown>,
  };
  const updateMany = vi.fn(async (_a: unknown) => ({ count: 1 }));
  const reserver = vi.fn(async () => 0);
  const kb = vi.fn(async () => undefined);
  const prisma = new Proxy(
    {
      contentGenJob: { findUnique: async () => ({ ...etat.job }), updateMany },
      coverageCampaign: { findUnique: async () => etat.campagne },
    } as Record<string, unknown>,
    {
      get(cible, nom: string) {
        if (nom in cible) return cible[nom];
        return new Proxy(
          {},
          {
            get: (_t, m: string) => async () =>
              m === "count" ? 0 : m.startsWith("findMany") ? [] : { count: 0 },
          },
        );
      },
    },
  );
  return { etat, updateMany, reserver, kb, prisma };
});

vi.mock("bullmq", () => {
  class Worker {
    constructor(_n: string, proc: (job: unknown) => Promise<unknown>) {
      h.etat.processeur = proc;
    }
    on() {
      return this;
    }
    close() {
      return Promise.resolve();
    }
  }
  class Queue {
    add() {
      return Promise.resolve();
    }
  }
  class UnrecoverableError extends Error {}
  class DelayedError extends Error {}
  return { Worker, Queue, UnrecoverableError, DelayedError };
});
vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
  logGeneration: vi.fn(async () => undefined),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/server/content-gen/queue/reservation-jour-io", () => ({
  portReservationJourReel: () => ({
    reserver: h.reserver,
    liberer: async () => undefined,
    depenseDuJour: async () => 0,
  }),
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: async () => ({ active: false }),
}));
vi.mock("@/server/content-gen/kb-health", () => ({
  assertKbReady: h.kb,
  KbNotReadyError: class extends Error {},
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (_k: string, def: unknown) => def,
}));

import { MOTIF_CAMPAGNE_ARRETEE } from "@/server/content-gen/campaigns/campagne-arretee";
import { startContentGenWorker } from "../content-gen-worker";

const lancer = () => {
  startContentGenWorker();
  return h.etat.processeur!({
    id: "gen-job-1",
    name: "generate",
    attemptsMade: 0,
    opts: { attempts: 3 },
    data: { contentGenJobId: "job-1", contentType: "blog_article", inputPayload: {} },
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  process.env["REDIS_URL"] = "redis://localhost:6379";
  h.etat.job = {
    id: "job-1",
    idempotencyKey: "cle",
    status: "queued",
    contentType: "blog_article",
    campaignId: "c1",
    startedAt: null,
    errorMessage: null,
    createdBy: null,
    inputPayload: {},
    outputJsonRaw: null,
  };
});

describe("worker : campagne arrêtée", () => {
  it.each([
    ["en pause", { status: "paused", archivedAt: null }, "queued"],
    ["annulée", { status: "cancelled", archivedAt: null }, "cancelled"],
    ["archivée", { status: "running", archivedAt: new Date() }, "cancelled"],
  ])("%s : aucun appel payant, job %s", async (_n, campagne, statut) => {
    h.etat.campagne = campagne;
    await lancer();
    expect(h.kb).not.toHaveBeenCalled();
    expect(h.reserver).not.toHaveBeenCalled();
    expect(h.updateMany).toHaveBeenCalledTimes(1);
    expect(h.updateMany.mock.calls[0]![0]).toMatchObject({ data: { status: statut } });
  });

  it("en pause : le motif de pause est posé", async () => {
    h.etat.campagne = { status: "paused", archivedAt: null };
    await lancer();
    expect(h.updateMany.mock.calls[0]![0]).toMatchObject({
      data: { errorMessage: MOTIF_CAMPAGNE_ARRETEE },
    });
  });
});
