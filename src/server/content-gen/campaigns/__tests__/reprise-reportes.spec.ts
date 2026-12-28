// @vitest-environment node
/**
 * Reprise d'une campagne : ses articles reportés pour budget reviennent en file, sans doublon
 * d'entrée ni dépassement du plafond d'articles d'un jour.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  jobs: [] as Array<Record<string, unknown>>,
  cap: 3,
  consommes: 0,
  autres: 0,
  entrees: new Map<string, string>(),
  poses: [] as Array<{ jobId: string; delay: number }>,
  retires: [] as string[],
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { findMany: async () => h.jobs },
    coverageCampaign: { findUnique: async () => ({ dailyArticles: 50 }) },
  },
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (cle: string) =>
    cle === "daily_generation_cap"
      ? { maxPerDay: h.cap }
      : { publicationSansRelectureAutorisee: true },
}));
vi.mock("@/server/content-gen/recovery/backlog-recovery", () => ({
  countConsumedToday: async () => ({ consumedToday: h.consommes }),
}));
vi.mock("@/server/content-gen/queue/reportes-budget", () => ({
  lireReportesBudget: async () => ({ total: h.jobs.length + h.autres, parType: {} }),
}));
vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    getJob: async (cle: string) => {
      const etat = h.entrees.get(cle);
      if (!etat) return undefined;
      return { getState: async () => etat, remove: async () => void h.retires.push(cle) };
    },
    add: async (_n: string, _d: unknown, o: { jobId: string; delay?: number }) => {
      h.poses.push({ jobId: o.jobId, delay: o.delay ?? 0 });
    },
  })),
}));

import { remettreEnFileReportes } from "../reprise-reportes";

const MAINTENANT = new Date("2026-12-28T10:00:00Z");
const article = (n: number) => ({
  id: `j${n}`,
  contentType: "blog_article",
  targetSearchIntent: "informational",
  inputPayload: {},
  createdAt: new Date("2026-12-26T10:00:00Z"),
  updatedAt: new Date("2026-12-27T10:00:00Z"),
  retryCount: 0,
  qualityImprovementAttempts: 0,
});
const immediats = () => h.poses.filter((p) => p.delay === 0).length;

beforeEach(() => {
  process.env.REDIS_URL = "redis://test.invalid:6379";
  h.jobs = Array.from({ length: 7 }, (_, i) => article(i + 1));
  h.cap = 3;
  h.consommes = 0;
  h.autres = 0;
  h.entrees.clear();
  h.poses.length = 0;
  h.retires.length = 0;
});

describe("remettreEnFileReportes", () => {
  it("7 reportés, plafond 3 : 3 tout de suite, le reste les jours suivants, 3 par jour", async () => {
    expect(await remettreEnFileReportes("c1", MAINTENANT)).toBe(7);
    expect(immediats()).toBe(3);
    const jours = h.poses.slice(3).map((p) => Math.floor(p.delay / 86_400_000));
    expect(jours).toEqual([0, 0, 0, 1]);
    expect(h.poses.slice(3).every((p) => p.delay > 12 * 3_600_000)).toBe(true);
  });

  it("déjà consommés et reportés des autres campagnes retirés de la place du jour", async () => {
    h.consommes = 1;
    h.autres = 1;
    await remettreEnFileReportes("c1", MAINTENANT);
    expect(immediats()).toBe(1);
  });

  it("plafond 1 : un seul article aujourd'hui", async () => {
    h.cap = 1;
    await remettreEnFileReportes("c1", MAINTENANT);
    expect(immediats()).toBe(1);
  });

  it("entrée déjà vivante (génération ou réécriture) : aucun doublon, sa place reste prise", async () => {
    h.entrees.set("gen-j1", "delayed");
    h.entrees.set("content-gen-improve-0-j2", "waiting");
    expect(await remettreEnFileReportes("c1", MAINTENANT)).toBe(5);
    expect(h.poses.map((p) => p.jobId)).not.toContain("gen-j1");
    expect(h.poses.map((p) => p.jobId)).not.toContain("gen-j2");
    expect(immediats()).toBe(1);
  });

  it("entrée terminée : retirée puis reposée", async () => {
    h.entrees.set("gen-j1", "failed");
    expect(await remettreEnFileReportes("c1", MAINTENANT)).toBe(7);
    expect(h.retires).toEqual(["gen-j1"]);
  });

  it("base ou file en panne : la reprise n'échoue pas", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    h.jobs = null as never;
    await expect(remettreEnFileReportes("c1", MAINTENANT)).resolves.toBe(0);
  });
});
