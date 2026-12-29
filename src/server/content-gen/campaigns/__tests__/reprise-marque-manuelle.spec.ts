/** La tâche recréée (reprise, balayage) garde la marque « lancement à la main ». */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const file = vi.hoisted(() => {
  const memo = new Map<string, string>();
  const taches = new Map<
    string,
    { data: unknown; getState: () => Promise<string>; remove: () => Promise<void> }
  >();
  return {
    memo,
    taches,
    add: vi.fn(async (..._args: unknown[]) => ({})),
    getJob: async (cle: string) => taches.get(cle) ?? null,
    client: Promise.resolve({
      set: async (cle: string, v: string) => void memo.set(cle, v),
      get: async (cle: string) => memo.get(cle) ?? null,
    }),
  };
});

const ligne = vi.hoisted(() => ({
  id: "j1",
  contentType: "blog_article",
  targetSearchIntent: "informational",
  inputPayload: {},
  createdAt: new Date(),
  updatedAt: new Date(),
  retryCount: 0,
  qualityImprovementAttempts: 0,
  status: "running",
  errorMessage: null,
}));

vi.mock("bullmq", () => ({
  Queue: class {
    add = file.add;
    getJob = file.getJob;
    client = file.client;
  },
}));
vi.mock("@/lib/prisma", () => {
  const prisma: Record<string, unknown> = {
    contentGenJob: {
      findMany: async () => [ligne],
      count: async () => 0,
      findUnique: async () => ({ qualityImprovementAttempts: 0 }),
      updateMany: async () => ({ count: 1 }),
    },
    coverageCampaign: { findUnique: async () => ({ status: "running", archivedAt: null }) },
    reviewQueue: { updateMany: async () => ({ count: 0 }) },
  };
  prisma["$transaction"] = async (fn: (tx: unknown) => unknown) => fn(prisma);
  return { prisma };
});
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (_cle: string, defaut: unknown) => defaut,
}));
vi.mock("@/server/content-gen/queue/reportes-budget", () => ({
  lireReportesBudget: async () => ({ total: 0, parType: {}, ecrits: 0, enAttente: new Set() }),
  lireReveilsDuLendemain: async () => [],
}));

import { remettreEnFileReportes } from "../reprise-reportes";
import { DEFAULT_RECOVERY_SETTINGS, sweepStuckJobs } from "../../recovery/backlog-recovery";
import { memoriserLancementManuel } from "../../queue/marque-lancement-manuel";

const tache = (data: unknown) => ({
  data,
  getState: async () => "failed",
  remove: async () => void file.taches.delete("gen-j1"),
});
const chargeAjoutee = () => file.add.mock.calls[0]?.[1] as { lancementManuel?: boolean };

beforeEach(() => {
  vi.stubEnv("REDIS_URL", "redis://essai.invalid:6379");
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  file.memo.clear();
  file.taches.clear();
  file.add.mockClear();
});
afterEach(() => void vi.unstubAllEnvs());

const parLaFile = { getJob: file.getJob, add: file.add, client: file.client } as never;

describe.each([
  ["reprise", () => remettreEnFileReportes("c1")],
  ["balayage", () => sweepStuckJobs(parLaFile, DEFAULT_RECOVERY_SETTINGS)],
])("marque de lancement à la main : %s", (_nom, relancer) => {
  it("reprise de l'ancienne tâche avant de la remplacer", async () => {
    file.taches.set("gen-j1", tache({ lancementManuel: true }));
    await relancer();
    expect(chargeAjoutee().lancementManuel).toBe(true);
  });

  it("retrouvée quand la pause a retiré la tâche", async () => {
    await memoriserLancementManuel(parLaFile, "j1", { data: { lancementManuel: true } });
    await relancer();
    expect(chargeAjoutee().lancementManuel).toBe(true);
  });

  it("jamais inventée", async () => {
    file.taches.set("gen-j1", tache({}));
    await relancer();
    expect(file.add).toHaveBeenCalledOnce();
    expect(chargeAjoutee().lancementManuel).toBeUndefined();
  });
});
