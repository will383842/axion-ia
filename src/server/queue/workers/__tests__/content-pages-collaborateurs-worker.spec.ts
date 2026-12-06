import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("bullmq", () => ({ Worker: vi.fn() }));

const { executerSimilarite } = vi.hoisted(() => ({
  executerSimilarite: vi.fn().mockResolvedValue("terminee"),
}));
vi.mock("@/server/content-gen/pages-collaborateurs/similarite", () => ({ executerSimilarite }));

import { processJob } from "../content-pages-collaborateurs-worker";

afterEach(() => vi.restoreAllMocks());

describe("worker de la file equipe-textes", () => {
  it("tâche inconnue : journalisée et ignorée, sans exception", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(
      processJob({ data: { tache: "similarite-future", ameliorationId: "a1" } } as Parameters<
        typeof processJob
      >[0]),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith("[pages-collaborateurs-worker] tâche inconnue ignorée");
  });

  it("tâche similarite : aiguillée vers executerSimilarite", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await processJob({ data: { tache: "similarite", ameliorationId: "s1" } } as Parameters<
      typeof processJob
    >[0]);
    expect(executerSimilarite).toHaveBeenCalledWith("s1");
  });
});
