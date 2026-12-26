/** Relecture 1c de L6a : un dépôt n'est jamais caché en running_qa, jamais supprimé, jamais régénéré. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  contentGenJob: {
    findUnique: vi.fn(),
    update: vi.fn(async () => ({})),
    updateMany: vi.fn(async () => ({ count: 1 })),
  },
  reviewQueue: { upsert: vi.fn(async () => ({})) },
  $queryRaw: vi.fn(async (..._a: unknown[]) => []),
  $transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { NOM_TACHE_RELECTURE, idTacheRelecture, replierEnRelectureHumaine } from "./repli-depot-io";

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.$transaction.mockImplementation(async (f: (tx: unknown) => unknown) => f(prismaMock));
});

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
  it("la vérification payée est retirée du job terminé, sans toucher au reste du JSON", async () => {
    const texte = { bodyHtml: "<p>T</p>", generationTerminee: true, equipe: { a: 1 } };
    prismaMock.contentGenJob.findUnique.mockResolvedValue({
      status: "running_qa",
      createdBy: "depot-manuel",
      outputJsonRaw: { ...texte, verificationFinalePayee: { version: 1, dossier: null, lots: [] } },
    });
    expect(await replierEnRelectureHumaine("j1", "chaine_echec")).toBe(true);
    expect(prismaMock.contentGenJob.updateMany).toHaveBeenCalledWith({
      where: { id: "j1", status: "running_qa" },
      data: { outputJsonRaw: texte },
    });
  });
  it("verrouille la ligne (FOR UPDATE) puis lit et écrit dans la même transaction", async () => {
    prismaMock.contentGenJob.findUnique.mockResolvedValue({
      status: "running_qa",
      createdBy: "depot-manuel",
    });
    await replierEnRelectureHumaine("j1", "m");
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    const [morceaux, id] = prismaMock.$queryRaw.mock.calls[0] as unknown as [string[], string];
    expect(morceaux.join("?")).toMatch(/content_gen_jobs.*FOR UPDATE/);
    expect(id).toBe("j1");
    const ordre = (f: { mock: { invocationCallOrder: number[] } }) =>
      f.mock.invocationCallOrder[0]!;
    expect(ordre(prismaMock.$transaction)).toBeLessThan(ordre(prismaMock.$queryRaw));
    expect(ordre(prismaMock.$queryRaw)).toBeLessThan(ordre(prismaMock.contentGenJob.findUnique));
  });
  it("sans vérification rangée : `outputJsonRaw` n'est pas réécrit", async () => {
    for (const outputJsonRaw of [{ bodyHtml: "<p>T</p>" }, null, undefined, "x", []]) {
      prismaMock.contentGenJob.findUnique.mockResolvedValue({
        status: "running_qa",
        createdBy: "depot-manuel",
        outputJsonRaw,
      });
      await replierEnRelectureHumaine("j1", "m");
    }
    expect(prismaMock.contentGenJob.updateMany).not.toHaveBeenCalled();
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
