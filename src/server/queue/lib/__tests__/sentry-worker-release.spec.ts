/**
 * @vitest-environment node
 *
 * P-obs-5 : la release Sentry du worker est le SHA déployé.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const init = vi.hoisted(() => vi.fn());
vi.mock("@sentry/nextjs", () => ({ init }));

import { initialiserSentryWorker } from "../sentry-worker-init";

const CLES = ["SENTRY_DSN", "SENTRY_RELEASE", "AXION_IMAGE_SHA", "SOURCE_COMMIT"] as const;
const avant: Record<string, string | undefined> = {};

describe("release Sentry du worker", () => {
  beforeEach(() => {
    init.mockClear();
    for (const k of CLES) avant[k] = process.env[k];
    for (const k of CLES) delete process.env[k];
    process.env["SENTRY_DSN"] = "https://cle@o0.ingest.example.invalid/1";
  });
  afterEach(() => {
    for (const k of CLES) {
      if (avant[k] === undefined) delete process.env[k];
      else process.env[k] = avant[k];
    }
  });

  it("SENTRY_RELEASE prime sur SOURCE_COMMIT", () => {
    process.env["SENTRY_RELEASE"] = "sha-release";
    process.env["SOURCE_COMMIT"] = "sha-coolify";
    expect(initialiserSentryWorker()).toBe(true);
    expect(init.mock.calls[0]?.[0].release).toBe("sha-release");
  });

  it("SOURCE_COMMIT seul → release du worker", () => {
    process.env["SOURCE_COMMIT"] = "sha-coolify";
    initialiserSentryWorker();
    expect(init.mock.calls[0]?.[0].release).toBe("sha-coolify");
  });

  it("AXION_IMAGE_SHA prime sur SOURCE_COMMIT", () => {
    process.env["AXION_IMAGE_SHA"] = "sha-image";
    process.env["SOURCE_COMMIT"] = "sha-coolify";
    initialiserSentryWorker();
    expect(init.mock.calls[0]?.[0].release).toBe("sha-image");
  });

  it("AXION_IMAGE_SHA vide → SOURCE_COMMIT", () => {
    process.env["AXION_IMAGE_SHA"] = "";
    process.env["SOURCE_COMMIT"] = "sha-coolify";
    initialiserSentryWorker();
    expect(init.mock.calls[0]?.[0].release).toBe("sha-coolify");
  });
});
