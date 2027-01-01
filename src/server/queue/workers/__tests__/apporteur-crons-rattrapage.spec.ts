// Lot A2 : l'appel du rattrapage au démarrage du worker attend que le worker du réseau écoute et ne
// lève jamais.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  ordre: [] as string[],
  pret: vi.fn(),
  rattraper: vi.fn(),
}));

vi.mock("bullmq", () => ({
  Worker: class {
    on(): this {
      return this;
    }
    waitUntilReady() {
      return d.pret();
    }
  },
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/rattrapage-passage-quotidien", () => ({
  rattraperPassageQuotidien: (...a: unknown[]) => d.rattraper(...a),
}));

import {
  rattraperPassageQuotidienSiManque,
  startApporteurCronsWorker,
} from "../apporteur-crons-worker";

beforeEach(() => {
  process.env["REDIS_URL"] = "redis://doublure:6379";
  d.ordre = [];
  d.pret.mockReset().mockImplementation(async () => void d.ordre.push("ecoute"));
  d.rattraper.mockReset().mockImplementation(async () => {
    d.ordre.push("rattrapage");
    return "ajoute";
  });
});

describe("rattrapage au démarrage du worker", () => {
  it("après que le worker du réseau écoute", async () => {
    startApporteurCronsWorker();
    await expect(rattraperPassageQuotidienSiManque()).resolves.toBe("ajoute");
    expect(d.ordre).toEqual(["ecoute", "rattrapage"]);
  });

  it("Redis en panne : aucune exception, le démarrage continue", async () => {
    const journal = vi.spyOn(console, "warn").mockImplementation(() => {});
    startApporteurCronsWorker();
    d.pret.mockRejectedValue(new Error("redis injoignable"));
    await expect(rattraperPassageQuotidienSiManque()).resolves.toBe("illisible");
    expect(d.rattraper).not.toHaveBeenCalled();
    journal.mockRestore();
  });

  it("appelé une fois, sans être attendu, après la pose des tâches planifiées", () => {
    const source = readFileSync(join(process.cwd(), "src/server/queue/worker.ts"), "utf8");
    const appels = source.match(/void rattraperPassageQuotidienSiManque\(\);/g) ?? [];
    expect(appels).toHaveLength(1);
    expect(source.indexOf(appels[0]!)).toBeGreaterThan(
      source.indexOf("await bootRepeatableJobs();"),
    );
  });
});
