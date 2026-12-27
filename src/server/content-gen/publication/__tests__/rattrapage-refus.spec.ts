import { describe, expect, it, vi } from "vitest";

vi.mock("bullmq", () => ({ Queue: vi.fn() }));

import { rattraperPublications, type PortRattrapage } from "../rattrapage-publication";

const ligne = (id: string, bodyHtml: string) => ({
  id,
  jobId: `j-${id}`,
  reviewNotes: "Note d'origine.",
  job: {
    contentType: "blog_article",
    createdAt: new Date("2026-12-01"),
    outputJsonRaw: { title: "Titre", bodyHtml },
  },
});

describe("rattrapage : un texte interdit n'est jamais remis en file", () => {
  it("la fiche repasse en attente avec le motif, les autres continuent", async () => {
    const updateMany = vi.fn(async () => ({ count: 1 }));
    const db = {
      reviewQueue: {
        findMany: vi.fn(async () => [
          ligne("r0", "<p>Notre audit IA coûte 3 500 € HT.</p>"),
          ligne("r1", "<p>Texte neutre.</p>"),
        ]),
        updateMany,
      },
      article: { findMany: vi.fn(async () => []) },
      contentGenJob: { updateMany: vi.fn(async () => ({ count: 1 })) },
    } as unknown as PortRattrapage;
    const enfiler = vi.fn(async (_id: string) => undefined);
    const b = await rattraperPublications(db, { enfiler, enVol: async () => false });
    expect(enfiler.mock.calls.map((c) => c[0])).toEqual(["r1"]);
    expect(b).toMatchObject({ enfilees: 1, refusees: 1, echecs: 0 });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: "r0", status: "approved" },
      data: {
        status: "pending",
        reviewNotes: expect.stringMatching(/^Note d'origine\.\n.*3 500/s),
      },
    });
  });
});

describe("rattrapage : une fiche refusée apparaît dans « À relire »", () => {
  it("le job repasse en needs_review", async () => {
    const job = vi.fn(async (_a: unknown) => ({ count: 1 }));
    const db = {
      reviewQueue: {
        findMany: vi.fn(async () => [ligne("r0", "<p>Notre audit IA coûte 3 500 € HT.</p>")]),
        updateMany: vi.fn(async () => ({ count: 1 })),
      },
      article: { findMany: vi.fn(async () => []) },
      contentGenJob: { updateMany: job },
    } as unknown as PortRattrapage;
    await rattraperPublications(db, { enfiler: vi.fn(), enVol: async () => false });
    expect(job).toHaveBeenCalledWith({
      where: { id: "j-r0", status: { in: ["needs_review", "approved", "publishing"] } },
      data: { status: "needs_review" },
    });
  });
});
