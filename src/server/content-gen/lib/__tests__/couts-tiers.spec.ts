/**
 * Constat 5 (audit CG 2026-12-16) — les embeddings Voyage et le scan Originality.ai sont
 * inscrits au registre des dépenses via `trackCost` ; un embedding « -stub » ou un scan en
 * repli n'inscrit rien ; un échec du registre ne casse jamais la génération.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { trackCostMock, generateEmbeddingMock } = vi.hoisted(() => ({
  trackCostMock: vi.fn(),
  generateEmbeddingMock: vi.fn(),
}));
vi.mock("../cost-tracker", () => ({ trackCost: trackCostMock }));
vi.mock("@/lib/knowledge/embeddings", () => ({ generateEmbedding: generateEmbeddingMock }));

import { computeTopicFingerprint } from "../../dedup/topic-fingerprint";
import { coutEmbeddingUsd, inscrireCoutEmbedding, inscrireCoutOriginality } from "../couts-tiers";

beforeEach(() => {
  vi.clearAllMocks();
  trackCostMock.mockResolvedValue(undefined);
  delete process.env["VOYAGE_AI_FINGERPRINT_FALLBACK"];
});

describe("couts-tiers", () => {
  it("calcule le coût Voyage au tarif voyage-3 (0,06 $ / M jetons)", () => {
    expect(coutEmbeddingUsd(1_000_000)).toBeCloseTo(0.06, 10);
    expect(coutEmbeddingUsd(0)).toBe(0);
    expect(coutEmbeddingUsd(Number.NaN)).toBe(0);
  });

  it("inscrit un embedding réel au registre, rattaché au job", async () => {
    await inscrireCoutEmbedding({
      jobId: "job-1",
      model: "voyage-3",
      modelVersion: "2026-06",
      tokensUsed: 2000,
    });
    expect(trackCostMock).toHaveBeenCalledTimes(1);
    expect(trackCostMock).toHaveBeenCalledWith(
      expect.objectContaining({
        jobId: "job-1",
        model: "voyage:voyage-3",
        tokensInput: 2000,
        costUsd: coutEmbeddingUsd(2000),
      }),
    );
  });

  it("n'inscrit rien pour un embedding stub (sans clé : rien n'a été payé)", async () => {
    await inscrireCoutEmbedding({
      model: "voyage-3",
      modelVersion: "2026-06-stub",
      tokensUsed: 2000,
    });
    expect(trackCostMock).not.toHaveBeenCalled();
  });

  it("inscrit un scan Originality payant, ignore le repli et le coût nul", async () => {
    await inscrireCoutOriginality({ costUsd: 0.01, fallback: false });
    expect(trackCostMock).toHaveBeenCalledWith(
      expect.objectContaining({ model: "originality-ai", costUsd: 0.01 }),
    );
    trackCostMock.mockClear();
    await inscrireCoutOriginality({ costUsd: 0.01, fallback: true });
    await inscrireCoutOriginality({ costUsd: 0, fallback: false });
    expect(trackCostMock).not.toHaveBeenCalled();
  });

  it("un échec du registre ne remonte jamais", async () => {
    trackCostMock.mockRejectedValueOnce(new Error("db down"));
    await expect(
      inscrireCoutEmbedding({ model: "voyage-3", modelVersion: "2026-06", tokensUsed: 10 }),
    ).resolves.toBeUndefined();
  });

  it("computeTopicFingerprint inscrit le coût de son embedding (jobId transmis)", async () => {
    generateEmbeddingMock.mockResolvedValue({
      embedding: new Array(1024).fill(0.1),
      model: "voyage-3",
      modelVersion: "2026-06",
      dimensionality: 1024,
      tokensUsed: 900,
    });
    const fp = await computeTopicFingerprint("un texte", { jobId: "job-7" });
    expect(fp).toMatch(/^[0-9a-f]{16}$/);
    expect(trackCostMock).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: "job-7", tokensInput: 900 }),
    );
  });

  it("computeTopicFingerprint n'inscrit rien pour un embedding stub", async () => {
    generateEmbeddingMock.mockResolvedValue({
      embedding: new Array(1024).fill(0.1),
      model: "voyage-3",
      modelVersion: "2026-06-stub",
      dimensionality: 1024,
      tokensUsed: 900,
    });
    expect(await computeTopicFingerprint("un texte", { jobId: "job-7" })).toBeNull();
    expect(trackCostMock).not.toHaveBeenCalled();
  });
});
