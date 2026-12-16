import { beforeEach, describe, expect, it, vi } from "vitest";

const add = vi.fn(async () => undefined);
const removeRepeatable = vi.fn(async () => true);
const close = vi.fn(async () => undefined);
vi.mock("bullmq", () => ({
  Worker: class {},
  Queue: class {
    add = add;
    removeRepeatable = removeRepeatable;
    close = close;
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/lib/site-url", () => ({ SITE_URL: "https://axion-ia.com" }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/server/content-gen/seo/gsc-client", () => ({
  gscInspectUrl: vi.fn(),
  gscPageMetricsForUrl: vi.fn(),
}));
vi.mock("@/server/content-gen/strategie/carte-requetes-source", () => ({
  chargerCarteRequetes: vi.fn(),
}));
vi.mock("@/server/content-gen/equipe/pilotage", () => ({ equipeEnMarche: async () => true }));
vi.mock("@/server/content-gen/equipe/mise-a-jour", () => ({ executerMiseAJour: vi.fn() }));
vi.mock("@/server/content-gen/equipe/mise-a-jour-reel", () => ({
  dependancesReelles: vi.fn(),
}));

describe("content-refresh : planification hebdomadaire", () => {
  beforeEach(() => {
    vi.resetModules();
    add.mockClear();
    removeRepeatable.mockClear();
    process.env.REDIS_URL = "redis://test.invalid:6379";
    process.env.CONTENT_REFRESH_ENABLED = "true";
    delete process.env.CONTENT_REFRESH_SCHEDULE_ENABLED;
  });

  it("éteinte par défaut : rien n'est posé", async () => {
    const { planifierContentRefresh } = await import("../content-refresh-worker");
    expect(await planifierContentRefresh()).toBe(false);
    expect(add).not.toHaveBeenCalled();
  });

  it("exige aussi CONTENT_REFRESH_ENABLED", async () => {
    process.env.CONTENT_REFRESH_SCHEDULE_ENABLED = "true";
    process.env.CONTENT_REFRESH_ENABLED = "false";
    const { planifierContentRefresh } = await import("../content-refresh-worker");
    expect(await planifierContentRefresh()).toBe(false);
    expect(add).not.toHaveBeenCalled();
  });

  it("allumée : lundi 04h UTC, signalement seul, 25 max, jobId fixe", async () => {
    process.env.CONTENT_REFRESH_SCHEDULE_ENABLED = "true";
    const { planifierContentRefresh } = await import("../content-refresh-worker");
    expect(await planifierContentRefresh()).toBe(true);
    expect(removeRepeatable).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledTimes(1);
    const [nom, data, opts] = add.mock.calls[0] as unknown as [
      string,
      Record<string, unknown>,
      { repeat: { pattern: string; tz: string }; jobId: string },
    ];
    expect(nom).toBe("cron-weekly");
    expect(data).toEqual({ trigger: "cron-weekly", maxPerRun: 25 });
    expect(data).not.toHaveProperty("tache");
    expect(opts.repeat).toEqual({ pattern: "0 4 * * 1", tz: "UTC" });
    expect(opts.jobId).toBe("content-refresh-weekly");
    expect(close).toHaveBeenCalled();
  });
});
