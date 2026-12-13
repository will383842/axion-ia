import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({ add: vi.fn(), getJob: vi.fn() })),
}));

import {
  enqueuePublish,
  estProductionReelle,
} from "../enfiler-publication";

describe("estProductionReelle", () => {
  it("vrai seulement en production avec une vraie base", () => {
    expect(
      estProductionReelle({ NODE_ENV: "production", DATABASE_URL: "postgresql://u:p@db:5432/x" }),
    ).toBe(true);
    expect(
      estProductionReelle({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://stub:stub@stub.invalid:5432/stub",
      }),
    ).toBe(false);
    expect(estProductionReelle({ NODE_ENV: "development", DATABASE_URL: "postgresql://x" })).toBe(
      false,
    );
  });
});

describe("enqueuePublish sans Redis", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("lève en production réelle", async () => {
    vi.stubEnv("REDIS_URL", "");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", "postgresql://u:p@db:5432/x");
    await expect(enqueuePublish("rev-1", true)).rejects.toThrow("redis_absent");
  });

  it("ne lève pas en dev (avertissement seulement)", async () => {
    vi.stubEnv("REDIS_URL", "");
    vi.stubEnv("NODE_ENV", "development");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(enqueuePublish("rev-1", true)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
