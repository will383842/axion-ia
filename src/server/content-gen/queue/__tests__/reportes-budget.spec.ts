// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: { contentGenJob: { findMany } } }));

import { computeCampaignTickBudget } from "../../scheduler/anti-burst";
import { lireReportesBudget } from "../reportes-budget";

const DEBUT = new Date("2026-12-27T23:00:00Z");

beforeEach(() => vi.clearAllMocks());

describe("reportés pour budget : déduits du volume du jour", () => {
  it("lit les jobs créés avant aujourd'hui, encore en attente pour budget", async () => {
    findMany.mockResolvedValue([
      { contentType: "blog_article" },
      { contentType: "blog_article" },
      { contentType: "qa_derived" },
    ]);
    expect(await lireReportesBudget(DEBUT)).toEqual({
      total: 3,
      parType: { blog_article: 2, qa_derived: 1 },
    });
    expect(findMany.mock.calls[0]![0].where).toEqual({
      createdAt: { lt: DEBUT },
      errorMessage: { startsWith: "report_plafond_" },
      status: { not: "cancelled" },
      AND: [
        // En attente, ou écrit aujourd'hui : la place reste prise après le réveil.
        { OR: [{ status: "queued" }, { startedAt: { gte: DEBUT } }] },
        // Une campagne en pause, annulée ou archivée ne retient la place de personne.
        {
          OR: [
            { campaignId: null },
            {
              campaign: {
                status: { in: ["running", "scheduled", "completed"] },
                archivedAt: null,
              },
            },
          ],
        },
      ],
      // Déjà compté parmi les relances du jour : pas deux fois.
      NOT: { retryCount: { gt: 0 }, updatedAt: { gte: DEBUT } },
    });
  });

  it("10 reportés et plafond 15 : 5 créations au plus", async () => {
    findMany.mockResolvedValue(Array.from({ length: 10 }, () => ({ contentType: "blog_article" })));
    const { total } = await lireReportesBudget(DEBUT);
    const place = computeCampaignTickBudget({
      dailyTarget: 15,
      createdToday: total,
      msSinceStartOfDay: 24 * 3_600_000,
      antiBurstEnabled: true,
    });
    expect(place).toBeLessThanOrEqual(5);
  });

  it("lecture en échec : rien n'est déduit, le tick continue", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    findMany.mockRejectedValue(new Error("base"));
    expect(await lireReportesBudget(DEBUT)).toEqual({ total: 0, parType: {} });
  });
});
