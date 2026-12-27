/**
 * Un job en quarantaine qui porte un article mais n'a pas de fiche en reçoit une ; son statut ne
 * change pas et rien n'est enfilé ni publié.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  jobs: [] as Array<Record<string, unknown>>,
  fiches: new Map<string, Record<string, unknown>>(),
  ajouts: vi.fn(),
  majJob: vi.fn(),
}));

vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({ add: h.ajouts, getJob: async () => null })),
}));

vi.mock("@/lib/prisma", () => {
  type Filtre = { status: unknown };
  const statutVoulu = (j: Record<string, unknown>, f: Filtre): boolean => {
    const s = f.status as string | { in: string[] };
    return typeof s === "string" ? j["status"] === s : s.in.includes(j["status"] as string);
  };
  const prisma = {
    $transaction: async (fn: (tx: unknown) => unknown): Promise<unknown> => fn(prisma),
    contentGenJob: {
      findMany: async (a: { where: { OR: Filtre[] } }) =>
        h.jobs
          .filter((j) => !h.fiches.has(j["id"] as string))
          .filter((j) => a.where.OR.some((f) => statutVoulu(j, f)))
          .map((j) => ({ ...j })),
      update: h.majJob,
      updateMany: async (a: { where: { id: string; status: string }; data: object }) => {
        h.majJob(a);
        const j = h.jobs.find((x) => x["id"] === a.where.id && x["status"] === a.where.status);
        if (j) Object.assign(j, a.data);
        return { count: j ? 1 : 0 };
      },
    },
    reviewQueue: {
      createMany: async (a: { data: Array<{ jobId: string }> }) => {
        let count = 0;
        for (const d of a.data) {
          if (h.fiches.has(d.jobId)) continue;
          h.fiches.set(d.jobId, d);
          count++;
        }
        return { count };
      },
    },
  };
  return { prisma };
});

import { sweepNeedsReviewSansFiche } from "../backlog-recovery";

const quarantaine = (id: string, sortie: unknown): Record<string, unknown> => ({
  id,
  status: "quarantined_critical",
  outputJsonRaw: sortie,
  idempotencyKey: id,
  inputPayload: {},
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  h.fiches = new Map();
  h.jobs = [];
});

describe("balayage : quarantaine sans fiche", () => {
  it("crée la fiche à relire, le job reste en quarantaine et rien n'est enfilé", async () => {
    h.jobs = [quarantaine("q1", { title: "Titre", bodyHtml: "<p>Texte</p>" })];

    await expect(sweepNeedsReviewSansFiche()).resolves.toBe(1);

    expect(h.fiches.get("q1")).toMatchObject({ jobId: "q1", status: "pending" });
    expect(h.jobs[0]?.["status"]).toBe("quarantined_critical");
    expect(h.majJob).not.toHaveBeenCalled();
    expect(h.ajouts).not.toHaveBeenCalled();
  });

  it("un texte vide ne reçoit pas de fiche", async () => {
    h.jobs = [quarantaine("q2", { title: "Titre", bodyHtml: "  " })];

    await expect(sweepNeedsReviewSansFiche()).resolves.toBe(0);
    expect(h.fiches.size).toBe(0);
  });
});
