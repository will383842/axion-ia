// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: { contentGenJob: { findMany } } }));

import { computeCampaignTickBudget } from "../../scheduler/anti-burst";
import { lireReportesBudget } from "../reportes-budget";

const DEBUT = new Date("2026-12-27T23:00:00Z");

beforeEach(() => vi.clearAllMocks());

describe("reportés pour budget : déduits du volume du jour", () => {
  it("sépare les reportés en attente de ceux déjà commencés aujourd'hui", async () => {
    findMany.mockResolvedValue([
      { id: "a", contentType: "blog_article", startedAt: null },
      {
        id: "b",
        contentType: "blog_article",
        startedAt: new Date(DEBUT.getTime() + 3_600_000),
      },
      { id: "c", contentType: "qa_derived", startedAt: new Date(DEBUT.getTime() - 3_600_000) },
    ]);
    expect(await lireReportesBudget(DEBUT)).toEqual({
      total: 3,
      parType: { blog_article: 2, qa_derived: 1 },
      ecrits: 1,
      enAttente: new Set(["a", "c"]),
    });
  });

  // Chaque filtre compte : sans celui de la campagne, 15 reportés d'une campagne en pause
  // prendraient tout le plafond et aucune autre campagne ne produirait.
  it("ne retient que les places dues (campagne active, article non annulé, hors correction d'un ancien article)", async () => {
    findMany.mockResolvedValue([]);
    await lireReportesBudget(DEBUT);
    expect(findMany.mock.calls[0]![0].where).toEqual({
      createdAt: { lt: DEBUT },
      status: { not: "cancelled" },
      OR: [
        {
          startedAt: { gte: DEBUT },
          OR: [
            { errorMessage: { startsWith: "report_plafond_" } },
            { qualityImprovementAttempts: 0 },
            { logs: { none: { step: "kb_retrieve", timestamp: { lt: DEBUT } } } },
          ],
        },
        {
          status: "queued",
          errorMessage: { startsWith: "report_plafond_" },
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
      NOT: { retryCount: { gt: 0 }, updatedAt: { gte: DEBUT } },
    });
  });

  it("10 reportés et plafond 15 : 5 créations au plus", async () => {
    findMany.mockResolvedValue(
      Array.from({ length: 10 }, (_, i) => ({
        id: `j${i}`,
        contentType: "blog_article",
        startedAt: null,
      })),
    );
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
    expect(await lireReportesBudget(DEBUT)).toEqual({
      total: 0,
      parType: {},
      ecrits: 0,
      enAttente: new Set(),
    });
  });
});
