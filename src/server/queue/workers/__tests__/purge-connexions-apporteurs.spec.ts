/** Bloc 8 du worker de purge : connexions des apporteurs de plus de 12 mois, et rien d'autre. */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { deleteMany, autres } = vi.hoisted(() => ({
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
          if (nom === "apporteurConnexion") return { deleteMany };
          if (!cache.has(nom)) {
            cache.set(nom, {
              deleteMany: vi.fn(async () => (autres.add(nom), { count: 0 })),
              delete: vi.fn(async () => (autres.add(nom), {})),
              findMany: vi.fn(async () => []),
              count: vi.fn(async () => 0),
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
    deleteMany.mockReset();
    deleteMany.mockResolvedValue({ count: 4 });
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

  it("efface les lignes dont `debutAt` est antérieur à maintenant − 12 mois, sans autre filtre", async () => {
    await executerPurgeRetention();
    expect(deleteMany).toHaveBeenCalledTimes(1);
    expect(deleteMany).toHaveBeenCalledWith({
      where: { debutAt: { lt: new Date("2025-12-04T03:00:00.000Z") } },
    });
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
    deleteMany.mockRejectedValue(new Error("down"));
    await expect(executerPurgeRetention()).resolves.toBeUndefined();
    expect(captureWorkerError).toHaveBeenCalled();
  });

  it("table absente : aucune alerte", async () => {
    deleteMany.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    await executerPurgeRetention();
    expect(captureWorkerError).not.toHaveBeenCalled();
  });
});
