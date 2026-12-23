/** Lot L4 (relecture 1c, défaut 3) : la place du jour est prise de façon atomique, jamais plus de 2. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const ens = new Map<string, Set<string>>();
vi.mock("@/lib/redis", () => ({
  redis: {
    // Même sémantique que le script Lua de la façade, exécutée d'un bloc (Redis est mono-fil).
    eval: vi.fn(async (_script: string, _n: number, cle: string, job: string, max: string) => {
      const e = ens.get(cle) ?? new Set<string>();
      ens.set(cle, e);
      if (e.has(job)) return 1;
      if (e.size >= Number(max)) return 0;
      e.add(job);
      return 1;
    }),
  },
}));
const prismaMock = vi.hoisted(() => ({
  contentGenJob: { updateMany: vi.fn(async () => ({ count: 1 })) },
  reviewQueue: { upsert: vi.fn(async () => ({})) },
  $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(prismaMock)),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { redis } from "@/lib/redis";
import { dependancesReelles, reprendreEnAvalChaine, terminerJobChaine } from "./execution-io";

beforeEach(() => {
  ens.clear();
  vi.clearAllMocks();
});

describe("prendrePlaceDuJour", () => {
  it("5 jobs en parallèle : exactement 2 places, jamais 3", async () => {
    const r = await Promise.all(
      ["a", "b", "c", "d", "e"].map((j) => dependancesReelles.prendrePlaceDuJour(j)),
    );
    expect(r.filter(Boolean).length).toBe(2);
    const cle = [...ens.keys()][0]!;
    expect(ens.get(cle)!.size).toBeLessThanOrEqual(2);
  });

  it("séquentiel : 2 places puis refus, la place d'un refusé est rendue", async () => {
    expect(await dependancesReelles.prendrePlaceDuJour("a")).toBe(true);
    expect(await dependancesReelles.prendrePlaceDuJour("b")).toBe(true);
    expect(await dependancesReelles.prendrePlaceDuJour("c")).toBe(false);
    expect([...ens.values()][0]!.has("c")).toBe(false);
    expect([...ens.values()][0]!.size).toBe(2);
  });

  it("un job qui a déjà sa place la garde (reprise)", async () => {
    await dependancesReelles.prendrePlaceDuJour("a");
    await dependancesReelles.prendrePlaceDuJour("b");
    expect(await dependancesReelles.prendrePlaceDuJour("a")).toBe(true);
  });

  it("Redis en erreur : pas de place (échec fermé)", async () => {
    vi.mocked(redis.eval).mockRejectedValueOnce(new Error("redis"));
    expect(await dependancesReelles.prendrePlaceDuJour("a")).toBe(false);
  });
});

describe("reprendreEnAvalChaine (relecture 1c, défaut 2)", () => {
  it("a_relire après un échec en aval : needs_review + fiche de relecture (upsert), jamais failed", async () => {
    await reprendreEnAvalChaine("job-1", "a_relire", "failed");
    expect(prismaMock.contentGenJob.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "needs_review" }) }),
    );
    expect(prismaMock.reviewQueue.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { jobId: "job-1" }, update: {} }),
    );
  });
  it("abandonne : cancelled", async () => {
    await reprendreEnAvalChaine("job-1", "abandonne", "failed");
    expect(prismaMock.contentGenJob.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "cancelled" }) }),
    );
    expect(prismaMock.reviewQueue.upsert).not.toHaveBeenCalled();
  });
  it("un job déjà en relecture, approuvé ou publié garde son statut", async () => {
    for (const statut of ["needs_review", "approved", "published"]) {
      prismaMock.contentGenJob.updateMany.mockClear();
      await reprendreEnAvalChaine("job-1", "a_relire", statut);
      expect(prismaMock.contentGenJob.updateMany).toHaveBeenCalledWith({
        where: { id: "job-1", status: { not: "cancelled" } },
        data: { status: statut },
      });
      expect(prismaMock.reviewQueue.upsert).not.toHaveBeenCalled();
    }
  });
});

describe("fin de chaîne : le booléen dit si quelque chose a été écrit", () => {
  const jeton = new Date("2026-01-01T10:00:00Z");
  it("reprendreEnAvalChaine : vrai si écrit, faux si annulé ou relancé (count 0, aucune fiche)", async () => {
    expect(await reprendreEnAvalChaine("job-1", "abandonne", "failed", jeton)).toBe(true);
    expect(await reprendreEnAvalChaine("job-1", "a_relire", "approved", jeton)).toBe(true);
    prismaMock.contentGenJob.updateMany.mockResolvedValue({ count: 0 });
    prismaMock.reviewQueue.upsert.mockClear();
    expect(await reprendreEnAvalChaine("job-1", "abandonne", "failed", jeton)).toBe(false);
    expect(await reprendreEnAvalChaine("job-1", "a_relire", "failed", jeton)).toBe(false);
    expect(await reprendreEnAvalChaine("job-1", "a_relire", "approved", jeton)).toBe(false);
    expect(prismaMock.reviewQueue.upsert).not.toHaveBeenCalled();
    prismaMock.contentGenJob.updateMany.mockResolvedValue({ count: 1 });
  });

  it("terminerJobChaine : vrai si écrit, faux si annulé ou relancé", async () => {
    const r = { issue: "reporte", coutUsd: 0.1, detail: "plafond" } as never;
    expect(await terminerJobChaine("job-1", r, Date.now(), jeton)).toBe(true);
    prismaMock.contentGenJob.updateMany.mockResolvedValue({ count: 0 });
    expect(await terminerJobChaine("job-1", r, Date.now(), jeton)).toBe(false);
    prismaMock.contentGenJob.updateMany.mockResolvedValue({ count: 1 });
  });
});
