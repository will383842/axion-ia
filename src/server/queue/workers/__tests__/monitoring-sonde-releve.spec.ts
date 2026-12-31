// @vitest-environment node
/** La sonde du relevé des e-mails est branchée au passage horaire, et pas au passage hebdomadaire. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";

const h = vi.hoisted(() => ({
  sonde: vi.fn(async () => undefined),
  processeur: null as null | ((job: Job) => Promise<void>),
}));

vi.mock("@/server/email/sonde-releve-non-ranges", () => ({ surveillerReleveNonRanges: h.sonde }));
// Les autres contrôles échouent sans base : le passage les isole, seule la sonde est observée.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async () => ({}),
}));
vi.mock("@/server/backups/surveillance", () => ({ surveillerSauvegardes: async () => undefined }));
vi.mock("bullmq", async (original) => ({
  ...(await original<typeof import("bullmq")>()),
  Queue: vi.fn(),
  Worker: vi.fn().mockImplementation((_n: string, fn: (job: Job) => Promise<void>) => {
    h.processeur = fn;
    return { on: vi.fn(), close: vi.fn() };
  }),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));

import {
  INDEXATION_HEBDO_TRIGGER,
  startContentMonitoringWorker,
} from "../content-monitoring-worker";

describe("surveillance : sonde du relevé des e-mails", () => {
  beforeEach(() => {
    h.sonde.mockClear();
    process.env.REDIS_URL = "redis://test.invalid:6379";
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    startContentMonitoringWorker();
  });

  it.each([
    ["cron", 1],
    [INDEXATION_HEBDO_TRIGGER, 0],
  ])("passage « %s » : %i appel(s)", async (trigger, appels) => {
    await h.processeur!({ id: "t", data: { trigger } } as Job).catch(() => undefined);
    expect(h.sonde).toHaveBeenCalledTimes(appels as number);
  });
});
