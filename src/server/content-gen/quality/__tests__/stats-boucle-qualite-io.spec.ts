import { beforeEach, describe, expect, it, vi } from "vitest";

const logFindMany = vi.fn();
const jobFindMany = vi.fn();
const configLue = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    generationLog: { findMany: (a: unknown) => logFindMany(a) },
    contentGenJob: { findMany: (a: unknown) => jobFindMany(a) },
  },
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readContentGenConfigDirect: (...a: unknown[]) => configLue(...a),
}));

import { LIMITE_LIGNES, lireStatsBoucle } from "../stats-boucle-qualite-io";

const MAINTENANT = new Date(Date.UTC(2026, 11, 18, 12));

beforeEach(() => {
  vi.clearAllMocks();
  configLue.mockResolvedValue(null);
  jobFindMany.mockResolvedValue([]);
});

describe("lireStatsBoucle", () => {
  it("borne la fenêtre à 7 jours avant « maintenant » et ne lit que les passages de la boucle", async () => {
    logFindMany.mockResolvedValue([]);
    await lireStatsBoucle(75, 85, MAINTENANT);
    const arg = logFindMany.mock.calls[0]![0] as {
      where: { step: string; timestamp: { gte: Date } };
    };
    expect(arg.where.step).toBe("quality_loop_pass");
    expect(arg.where.timestamp.gte.toISOString()).toBe("2026-12-11T12:00:00.000Z");
  });

  it("tronqué : garde les lignes les plus RÉCENTES, remises dans l'ordre, et le dit", async () => {
    // Lecture du plus récent au plus ancien : LIMITE + 1 lignes, la dernière (la plus ancienne) est perdue.
    const lignes = Array.from({ length: LIMITE_LIGNES + 1 }, (_, i) => ({
      jobId: i === LIMITE_LIGNES ? "ancien" : `j${i}`,
      timestamp: new Date(MAINTENANT.getTime() - i * 1000),
      metadata: { previous_score: 50 + (i % 10) },
    }));
    logFindMany.mockResolvedValue(lignes);
    jobFindMany.mockImplementation(async (a: { where: { id: { in: string[] } } }) =>
      a.where.id.in.map((id) => ({ id, qualityScore: 80, qualityImprovementAttempts: 1 })),
    );
    const r = await lireStatsBoucle(75, 85, MAINTENANT);
    expect(logFindMany.mock.calls[0]![0]).toMatchObject({
      orderBy: { timestamp: "desc" },
      take: LIMITE_LIGNES + 1,
    });
    expect(r.tronque).toBe(true);
    const ids = (jobFindMany.mock.calls[0]![0] as { where: { id: { in: string[] } } }).where.id.in;
    expect(ids).toHaveLength(LIMITE_LIGNES);
    expect(ids).not.toContain("ancien");
    expect(r.stats.passes).toBe(LIMITE_LIGNES);
  });

  it("non tronqué sous la limite ; cumul du mois lu seulement s'il est du mois courant", async () => {
    logFindMany.mockResolvedValue([
      { jobId: "a", timestamp: MAINTENANT, metadata: { previous_score: 50 } },
    ]);
    jobFindMany.mockResolvedValue([{ id: "a", qualityScore: 90, qualityImprovementAttempts: 1 }]);
    configLue.mockResolvedValue({ month: "2026-12", usd: 3.5 });
    const r = await lireStatsBoucle(75, 85, MAINTENANT);
    expect(r.tronque).toBe(false);
    expect(r.coutMoisUsd).toBe(3.5);
    configLue.mockResolvedValue({ month: "2026-11", usd: 9 });
    expect((await lireStatsBoucle(75, 85, MAINTENANT)).coutMoisUsd).toBe(0);
  });

  it("aucune dépense (aucune ligne) = 0 ; lecture en échec ou valeur illisible = null", async () => {
    logFindMany.mockResolvedValue([]);
    configLue.mockResolvedValue(null);
    expect((await lireStatsBoucle(75, 85, MAINTENANT)).coutMoisUsd).toBe(0);
    configLue.mockRejectedValue(new Error("db"));
    expect((await lireStatsBoucle(75, 85, MAINTENANT)).coutMoisUsd).toBeNull();
    configLue.mockResolvedValue({ month: "2026-12", usd: "x" });
    expect((await lireStatsBoucle(75, 85, MAINTENANT)).coutMoisUsd).toBeNull();
    configLue.mockResolvedValue({ usd: 3 });
    expect((await lireStatsBoucle(75, 85, MAINTENANT)).coutMoisUsd).toBeNull();
  });
});
