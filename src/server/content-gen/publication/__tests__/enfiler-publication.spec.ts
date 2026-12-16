import { afterEach, describe, expect, it, vi } from "vitest";

const getJob = vi.fn();
const add = vi.fn();
vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    add: (...a: unknown[]) => add(...a),
    getJob: (...a: unknown[]) => getJob(...a),
  })),
}));

import {
  enqueuePublish,
  estErreurRedisIndisponible,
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

describe("délai sur chaque appel Redis", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("getState sans réponse : redis_delai, jamais d'attente infinie", async () => {
    vi.useFakeTimers();
    vi.stubEnv("REDIS_URL", "redis://test.invalid:6379");
    getJob.mockResolvedValue({ getState: () => new Promise(() => undefined), remove: vi.fn() });
    const p = expect(enqueuePublish("rev-delai", true)).rejects.toThrow(/redis_delai.*getState/);
    await vi.advanceTimersByTimeAsync(9000);
    await p;
    expect(add).not.toHaveBeenCalled();
  });
});

describe("estErreurRedisIndisponible", () => {
  it("reconnaît redis_delai / redis_absent, y compris en cause", () => {
    expect(estErreurRedisIndisponible(new Error("redis_delai : add sans réponse"))).toBe(true);
    expect(estErreurRedisIndisponible(new Error("redis_absent : x"))).toBe(true);
    expect(
      estErreurRedisIndisponible(
        new Error("publication_non_enfilee", { cause: new Error("redis_delai : x") }),
      ),
    ).toBe(true);
    expect(estErreurRedisIndisponible(new Error("autre"))).toBe(false);
    expect(estErreurRedisIndisponible("redis_delai")).toBe(false);
  });
});
