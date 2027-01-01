/** Un article retiré « pour de bon » ne repart par aucun chemin de reprise. */
import { describe, expect, it, vi } from "vitest";
import type { Queue } from "bullmq";

const h = vi.hoisted(() => ({ trouver: vi.fn(async () => []), compter: vi.fn(async () => 0) }));
vi.mock("@/lib/prisma", () => ({
  prisma: { reviewQueue: { findMany: h.trouver, count: h.compter } },
}));
vi.mock("@/server/actions/content-gen/kill-switch", () => ({
  getKillSwitch: async () => ({ active: false }),
}));

import { lireApprouves } from "@/features/console-contenus/relire/lire-approuves";
import { diagnostiquerJobPlan } from "../../plan-365/reprise";
import { requeueContentGenJob } from "../../recovery/backlog-recovery";
import { CLE_RETIRE, OU_RETIRE_JAMAIS_PUBLIE } from "../retrait-marque";

describe("retrait : refus de relance", () => {
  it("la remise en file partagée ne touche ni la file ni la base", async () => {
    const file = { getJob: vi.fn(), add: vi.fn() };
    const repris = await requeueContentGenJob(file as unknown as Queue, {
      id: "j1",
      contentType: "blog_article",
      targetSearchIntent: "informational",
      inputPayload: {},
      retryCount: 0,
      status: "cancelled",
      outputJsonRaw: { [CLE_RETIRE]: true },
    });
    expect(repris).toBe(false);
    expect(file.getJob).not.toHaveBeenCalled();
  });

  it("la reprise du plan ne le reprend pas, même sur un motif d'ordinaire repris", () => {
    const d = diagnostiquerJobPlan({
      id: "j1",
      idSujet: "E01",
      status: "cancelled",
      errorMessage: "Keyword lock held",
      retryCount: 0,
      retire: true,
    });
    expect(d.reprenable).toBe(false);
    expect(d.raison).toContain("retiré pour de bon");
  });

  it("le filtre des doublons ne vise que les tâches annulées marquées", () => {
    expect(OU_RETIRE_JAMAIS_PUBLIE.status).toEqual({ in: ["cancelled"] });
  });

  it("« Approuvés » ne montre plus les candidates", async () => {
    await lireApprouves(new Date(), ["j1"]);
    expect(h.trouver).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ jobId: { notIn: ["j1"] } }) }),
    );
    expect(h.compter).toHaveBeenCalledWith({
      where: expect.objectContaining({ jobId: { notIn: ["j1"] } }),
    });
  });
});
