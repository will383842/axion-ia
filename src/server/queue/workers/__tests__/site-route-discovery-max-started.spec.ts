/**
 * Boucle des tâches planifiées — le worker `site-route-discovery` pose
 * `maxStartedAttempts` : un cron dont le verrou expire échappe à maxStalledCount
 * et serait rejoué sans fin ; l'option le fait échouer avant le traitement.
 */

import { describe, expect, it, vi } from "vitest";

const { workerCtorMock } = vi.hoisted(() => ({
  workerCtorMock: vi.fn(() => ({ on: vi.fn(), close: vi.fn() })),
}));

vi.mock("bullmq", () => ({ Worker: workerCtorMock }));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({}) }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));

describe("site-route-discovery-worker — maxStartedAttempts", () => {
  it("pose maxStartedAttempts: 3 sans toucher lockDuration", async () => {
    const mod = await import("../site-route-discovery-worker");
    mod.startSiteRouteDiscoveryWorker();
    const opts = (
      workerCtorMock.mock.calls as unknown as Array<[string, unknown, Record<string, unknown>]>
    )[0]![2];
    expect(opts["maxStartedAttempts"]).toBe(3);
    expect(opts["lockDuration"]).toBe(600_000);
  });
});
