/** Relecture 1c de L6a : un dépôt n'est jamais caché en running_qa, jamais supprimé, jamais régénéré. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  contentGenJob: { findUnique: vi.fn(), update: vi.fn(async () => ({})) },
  reviewQueue: { upsert: vi.fn(async () => ({})) },
  $transaction: vi.fn(async (ops: unknown[]) => ops),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { NOM_TACHE_RELECTURE, idTacheRelecture, replierEnRelectureHumaine } from "./repli-depot-io";

beforeEach(() => vi.clearAllMocks());

describe("replierEnRelectureHumaine", () => {
  it("un dépôt running_qa passe en needs_review avec sa fiche (upsert)", async () => {
    prismaMock.contentGenJob.findUnique.mockResolvedValue({
      status: "running_qa",
      createdBy: "depot-manuel",
    });
    expect(await replierEnRelectureHumaine("j1", "chaine_echec")).toBe(true);
    expect(prismaMock.contentGenJob.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "needs_review", errorMessage: "chaine_echec" }),
      }),
    );
    expect(prismaMock.reviewQueue.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { jobId: "j1" }, update: {} }),
    );
  });
  it("sans effet sur un job déjà en relecture, publié, absent ou qui n'est pas un dépôt", async () => {
    for (const j of [
      { status: "needs_review", createdBy: "depot-manuel" },
      { status: "published", createdBy: "depot-manuel" },
      { status: "running_qa", createdBy: "autre" },
      null,
    ]) {
      prismaMock.contentGenJob.findUnique.mockResolvedValue(j);
      expect(await replierEnRelectureHumaine("j1", "m")).toBe(false);
    }
    expect(prismaMock.contentGenJob.update).not.toHaveBeenCalled();
    expect(prismaMock.reviewQueue.upsert).not.toHaveBeenCalled();
  });
  it("nom et identifiant de tâche stables", () => {
    expect(NOM_TACHE_RELECTURE).toBe("chaine-relecture");
    expect(idTacheRelecture("abc")).toBe("chaine-relecture-abc");
  });
});
