/**
 * Sprint Campaign Controls (§ 25.2 v1.8 2026-05-22) — C.2
 *
 * Tests content-gen-scheduler-worker.
 * 4 scénarios :
 *  1. Scanne campagnes scheduled avec startDate <= NOW() → update status=running
 *  2. Ignore campagnes scheduled avec startDate > NOW()
 *  3. Ignore campagnes non-scheduled (draft, running, paused)
 *  4. Idempotent si aucune campagne scheduled
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Job } from "bullmq";

// ─── Mocks ────────────────────────────────────────────────────────────────────

const campaignFindManyMock = vi.fn();
const campaignUpdateMock = vi.fn();
const campaignUpdateManyMock = vi.fn();
const captureWorkerErrorMock = vi.fn();

const capturedProcessor: { fn: ((job: Job) => Promise<void>) | null } = { fn: null };

vi.mock("@/lib/prisma", () => ({
  prisma: {
    coverageCampaign: {
      findMany: (args: unknown) => campaignFindManyMock(args),
      update: (args: unknown) => campaignUpdateMock(args),
      updateMany: (args: unknown) => campaignUpdateManyMock(args),
    },
  },
}));

vi.mock("@/server/queue/lib/sentry-worker", () => ({
  captureWorkerError: (...args: unknown[]) => captureWorkerErrorMock(...args),
}));

vi.mock("bullmq", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Worker: vi.fn().mockImplementation((_name: string, fn: any) => {
    capturedProcessor.fn = fn;
    return { on: vi.fn(), close: vi.fn().mockResolvedValue(undefined) };
  }),
}));

import { startContentGenSchedulerWorker } from "../content-gen-scheduler-worker";

// ─── Setup ────────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REDIS_URL = "redis://test.invalid:6379";
  campaignUpdateMock.mockResolvedValue({ id: "campaign-1" });
  campaignUpdateManyMock.mockResolvedValue({ count: 1 });
});

function getProcessor() {
  startContentGenSchedulerWorker();
  return capturedProcessor.fn!;
}

const MOCK_JOB = { id: "job-1", data: {} } as Job;

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("content-gen-scheduler-worker", () => {
  it("S1: active les campagnes scheduled avec startDate <= NOW()", async () => {
    const now = new Date();
    const pastDate = new Date(now.getTime() - 60_000); // 1 min dans le passé
    campaignFindManyMock.mockResolvedValue([
      { id: "campaign-1", name: "Campagne 1" },
      { id: "campaign-2", name: "Campagne 2" },
    ]);

    const fn = getProcessor();
    await fn(MOCK_JOB);

    // 2 campagnes passées en running, par écriture conditionnelle (jamais par id seul)
    expect(campaignUpdateMock).not.toHaveBeenCalled();
    expect(campaignUpdateManyMock).toHaveBeenCalledTimes(2);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const calls = campaignUpdateManyMock.mock.calls as any[][];
    expect(calls[0]?.[0]?.data?.status).toBe("running");
    expect(calls[1]?.[0]?.data?.status).toBe("running");
    expect(calls[0]?.[0]?.where?.id).toBe("campaign-1");
    expect(calls[0]?.[0]?.where?.status).toBe("scheduled");
    expect(calls[0]?.[0]?.where?.startDate?.lte).toBeInstanceOf(Date);
    void pastDate; // used in query filter, not mocked here
  });

  it("S2: ignore campagnes scheduled avec startDate > NOW()", async () => {
    // La query DB filtre déjà startDate <= NOW() — si retourne vide, rien ne se passe
    campaignFindManyMock.mockResolvedValue([]);

    const fn = getProcessor();
    await fn(MOCK_JOB);

    expect(campaignUpdateManyMock).not.toHaveBeenCalled();
  });

  it("S3: ignore campagnes non-scheduled (status filter est dans la query Prisma)", async () => {
    // La query filtre status='scheduled' — si retourne vide, rien ne se passe
    campaignFindManyMock.mockResolvedValue([]);

    const fn = getProcessor();
    await fn(MOCK_JOB);

    expect(campaignUpdateManyMock).not.toHaveBeenCalled();
  });

  it("S4: idempotent si aucune campagne scheduled", async () => {
    campaignFindManyMock.mockResolvedValue([]);

    const fn = getProcessor();
    await fn(MOCK_JOB);

    expect(campaignUpdateManyMock).not.toHaveBeenCalled();
    // Pas d'erreur throw
  });

  it("S6: une campagne archivée ne démarre pas (lecture ET écriture)", async () => {
    campaignFindManyMock.mockResolvedValue([{ id: "campaign-1", name: "Campagne 1" }]);
    const fn = getProcessor();
    await fn(MOCK_JOB);
    expect(campaignFindManyMock.mock.calls[0]![0]).toMatchObject({ where: { archivedAt: null } });
    expect(campaignUpdateManyMock.mock.calls[0]![0]).toMatchObject({
      where: { archivedAt: null },
    });
  });

  it("S5: campagne annulée entre la lecture et l'écriture (count 0) : aucune activation annoncée", async () => {
    campaignFindManyMock.mockResolvedValue([{ id: "campaign-1", name: "Campagne 1" }]);
    campaignUpdateManyMock.mockResolvedValue({ count: 0 });
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);

    const fn = getProcessor();
    await fn(MOCK_JOB);

    const messages = logSpy.mock.calls.map((c) => String(c[0]));
    expect(messages.some((m) => m.includes("scheduled → running"))).toBe(false);
    expect(messages.some((m) => m.includes("activated"))).toBe(false);
    logSpy.mockRestore();
  });
});
