/** Bloc 8 du worker de purge : champs sensibles des connexions de plus de 12 mois vidés, rien supprimé. */
import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { updateMany, deleteMany, autres } = vi.hoisted(() => ({
  updateMany: vi.fn(),
  deleteMany: vi.fn(),
  autres: new Set<string>(),
}));

vi.mock("@/lib/prisma", () => {
  const cache = new Map<string, unknown>();
  return {
    prisma: new Proxy(
      {},
      {
        get(_c, nom: string) {
          if (nom === "$executeRaw") return async () => 0;
          if (nom === "apporteurConnexion") return { updateMany, deleteMany, delete: deleteMany };
          if (!cache.has(nom)) {
            cache.set(nom, {
              deleteMany: vi.fn(async () => (autres.add(nom), { count: 0 })),
              delete: vi.fn(async () => (autres.add(nom), {})),
              findMany: vi.fn(async () => []),
              count: vi.fn(async () => 0),
              updateMany: vi.fn(async () => ({ count: 0 })),
            });
          }
          return cache.get(nom);
        },
      },
    ),
  };
});
const { captureWorkerError } = vi.hoisted(() => ({ captureWorkerError: vi.fn() }));
vi.mock("@/server/newsletter/retention", () => ({ purgerOutboxCrm: vi.fn(async () => 0) }));
vi.mock("@/server/careers/cv-storage", () => ({ deleteCv: vi.fn() }));
vi.mock("@/server/careers/videos-candidat", () => ({ supprimerVideosCandidature: vi.fn() }));
vi.mock("bullmq", () => ({ Worker: class {} }));
vi.mock("../connection", () => ({ getBullConnectionOrThrow: () => ({}) }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError }));

import { executerPurgeRetention } from "../retention-purge-worker";

describe("purge des connexions des apporteurs", () => {
  beforeEach(() => {
    updateMany.mockReset();
    deleteMany.mockReset();
    updateMany.mockResolvedValue({ count: 4 });
    autres.clear();
    captureWorkerError.mockClear();
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T03:00:00.000Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("🛑 le passage périodique appelle l'allègement : champs vidés pour debutAt < maintenant − 12 mois", async () => {
    await executerPurgeRetention();
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith({
      where: { debutAt: { lt: new Date("2025-12-04T03:00:00.000Z") }, allegeeAt: null },
      data: {
        ipHash: null,
        appareil: null,
        systeme: null,
        navigateur: null,
        pays: null,
        ville: null,
        allegeeAt: new Date("2026-12-04T03:00:00.000Z"),
      },
    });
  });

  it("🛑 aucune ligne n'est supprimée", async () => {
    await executerPurgeRetention();
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it("le branchement existe dans le worker (import et appel du module d'allègement)", () => {
    const src = readFileSync("src/server/queue/workers/retention-purge-worker.ts", "utf8");
    expect(src).toContain("effacerConnexionsEchues");
    expect(src).toMatch(/await effacerConnexionsEchues\(/);
  });

  it("🛑 aucune autre table de personnes n'est supprimée par ce bloc", async () => {
    await executerPurgeRetention();
    for (const interdit of [
      "submission",
      "apporteurMessageRecu",
      "activityLog",
      "apporteurContrat",
    ]) {
      expect(autres.has(interdit), interdit).toBe(false);
    }
  });

  it("une panne est signalée sans interrompre la passe", async () => {
    updateMany.mockRejectedValue(new Error("down"));
    await expect(executerPurgeRetention()).resolves.toBeUndefined();
    expect(captureWorkerError).toHaveBeenCalled();
  });

  it("table absente : aucune alerte", async () => {
    updateMany.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    await executerPurgeRetention();
    expect(captureWorkerError).not.toHaveBeenCalled();
  });
});
