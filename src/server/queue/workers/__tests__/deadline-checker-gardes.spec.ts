// @vitest-environment node
/**
 * Arrêt de campagne à l'échéance : aucune écriture ne repose sur une lecture périmée.
 *
 * - la campagne n'est passée en `completed` que si elle est ENCORE dans le statut lu (une campagne
 *   annulée, archivée ou mise en pause entre-temps n'est pas réécrite, et rien n'est purgé ni
 *   journalisé) ;
 * - les jobs ne sont annulés que s'ils sont ENCORE `queued` (un job parti en génération entre la
 *   lecture et l'écriture n'est pas écrasé).
 *
 * Fausse base : les `updateMany` appliquent leurs conditions comme la vraie.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";

const h = vi.hoisted(() => {
  const etat = {
    campagne: { id: "camp-1", name: "Test", recurringSchedule: null, status: "running" } as {
      id: string;
      name: string;
      recurringSchedule: string | null;
      status: string;
    },
    jobs: [] as Array<{ id: string; status: string; errorMessage?: string | null }>,
    retires: [] as string[],
    journal: vi.fn(async () => undefined),
    processeur: null as null | ((job: unknown) => Promise<void>),
    apresLectureJobs: undefined as undefined | (() => void),
  };
  const dans = (cond: unknown, v: string) =>
    typeof cond === "string" ? cond === v : ((cond as { in?: string[] })?.in ?? []).includes(v);
  // Comme Postgres : `NOT startsWith` ne retient PAS une colonne NULL.
  type Clause = { errorMessage?: null; NOT?: { errorMessage: { startsWith: string } } };
  const passeOu = (ou: Clause[] | undefined, msg: string | null | undefined) =>
    ou === undefined ||
    ou.some((c) => {
      if (c.errorMessage === null) return msg === null || msg === undefined;
      const prefixe = c.NOT!.errorMessage.startsWith;
      return typeof msg === "string" && !msg.startsWith(prefixe);
    });
  const campaignUpdateMany = vi.fn(
    async (a: { where: { id: string; status?: unknown }; data: Record<string, unknown> }) => {
      const ok =
        a.where.id === etat.campagne.id &&
        (a.where.status === undefined || dans(a.where.status, etat.campagne.status));
      if (ok) Object.assign(etat.campagne, a.data);
      return { count: ok ? 1 : 0 };
    },
  );
  const jobUpdateMany = vi.fn(
    async (a: {
      where: { id?: { in: string[] }; status?: unknown; OR?: Clause[] };
      data: Record<string, unknown>;
    }) => {
      let n = 0;
      for (const j of etat.jobs) {
        if (a.where.id && !a.where.id.in.includes(j.id)) continue;
        if (a.where.status !== undefined && !dans(a.where.status, j.status)) continue;
        if (!passeOu(a.where.OR, j.errorMessage)) continue;
        Object.assign(j, a.data);
        n++;
      }
      return { count: n };
    },
  );
  return { etat, campaignUpdateMany, jobUpdateMany, passeOu };
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    coverageCampaign: {
      findMany: async () => [{ ...h.etat.campagne }],
      updateMany: h.campaignUpdateMany,
      update: async () => {
        throw new Error("écriture par id seul interdite");
      },
    },
    contentGenJob: {
      findMany: async (a: { where: { status: string; OR?: never } }) => {
        // Relecture d'après écriture (les annulés) : ni filtre `OR`, ni crochet de concurrence.
        if (a.where.status === "cancelled") {
          return h.etat.jobs.filter((j) => j.status === "cancelled").map((j) => ({ id: j.id }));
        }
        const vus = h.etat.jobs
          .filter((j) => j.status === "queued" && h.passeOu(a.where.OR, j.errorMessage))
          .map((j) => ({ id: j.id }));
        h.etat.apresLectureJobs?.();
        return vus;
      },
      updateMany: h.jobUpdateMany,
    },
  },
}));
vi.mock("@/server/content-gen/shared/activity-log-writer", () => ({
  acteurSysteme: (origine: string) => ({ adminUserId: null, origine }),
  ecrireJournalActivite: (...a: unknown[]) =>
    (h.etat.journal as (...x: unknown[]) => unknown)(...a),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    getJob: vi.fn(async (id: string) => ({
      getState: async () => "delayed",
      remove: async () => void h.etat.retires.push(id),
    })),
    removeRepeatable: vi.fn().mockResolvedValue(undefined),
  })),
  Worker: vi.fn().mockImplementation((_n: string, fn: (job: unknown) => Promise<void>) => {
    h.etat.processeur = fn;
    return { on: vi.fn(), close: vi.fn().mockResolvedValue(undefined) };
  }),
}));

import { startContentDeadlineCheckerWorker } from "../content-gen-deadline-checker";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  process.env.REDIS_URL = "redis://test.invalid:6379";
  h.etat.campagne = { id: "camp-1", name: "Test", recurringSchedule: null, status: "running" };
  h.etat.apresLectureJobs = undefined;
  h.etat.retires.length = 0;
  h.etat.jobs = [
    { id: "j-queued", status: "queued" },
    { id: "j-running", status: "running" },
  ];
});

async function passage() {
  startContentDeadlineCheckerWorker();
  await h.etat.processeur!({ id: "x", data: {} } as Job);
}

describe("arrêt de campagne à l'échéance", () => {
  it("campagne dans le statut lu : completed + jobs en file annulés + journal", async () => {
    await passage();
    expect(h.etat.campagne.status).toBe("completed");
    expect(h.etat.jobs.find((j) => j.id === "j-queued")?.status).toBe("cancelled");
    expect(h.etat.jobs.find((j) => j.id === "j-running")?.status).toBe("running");
    expect(h.etat.journal).toHaveBeenCalledTimes(1);
  });

  it.each(["cancelled", "paused", "completed", "archived"])(
    "campagne passée %s entre la lecture et l'écriture : inchangée, rien purgé ni journalisé",
    async (statut) => {
      // La lecture voit « running » ; la base est déjà passée à `statut` au moment d'écrire.
      h.campaignUpdateMany.mockImplementationOnce(async () => ({ count: 0 }));
      h.etat.campagne.status = statut;
      await passage();
      expect(h.etat.campagne.status).toBe(statut);
      expect(h.jobUpdateMany).not.toHaveBeenCalled();
      expect(h.etat.journal).not.toHaveBeenCalled();
    },
  );

  it("job parti en génération entre la lecture et l'écriture : jamais annulé", async () => {
    // Le job est vu `queued` à la lecture, puis passe `running` avant l écriture des jobs.
    h.etat.apresLectureJobs = () => {
      h.etat.jobs.find((j) => j.id === "j-queued")!.status = "running";
    };
    await passage();
    expect(h.etat.jobs.find((j) => j.id === "j-queued")?.status).toBe("running");
    const arg = h.jobUpdateMany.mock.calls[0]?.[0] as { where: { status?: unknown } };
    expect(arg.where.status).toBe("queued");
  });
});

describe("arrêt de campagne à l'échéance — jobs reportés pour budget", () => {
  it("reporté conservé (base et file) ; ordinaire et `errorMessage` NULL annulés", async () => {
    h.etat.jobs = [
      { id: "j-jour", status: "queued", errorMessage: "report_plafond_jour: 7" },
      { id: "j-mois", status: "queued", errorMessage: "report_plafond_mois: 1" },
      { id: "j-null", status: "queued", errorMessage: null },
      { id: "j-guide", status: "queued", errorMessage: "report_guide_absent: 1/5" },
    ];
    await passage();
    const statut = Object.fromEntries(h.etat.jobs.map((j) => [j.id, j.status]));
    expect(statut).toEqual({
      "j-jour": "queued",
      "j-mois": "queued",
      "j-null": "cancelled",
      "j-guide": "cancelled",
    });
    expect([...h.etat.retires].sort()).toEqual(["gen-j-guide", "gen-j-null"]);
  });

  it("job reporté entre la lecture et l'écriture : jamais annulé", async () => {
    h.etat.apresLectureJobs = () => {
      h.etat.jobs.find((j) => j.id === "j-queued")!.errorMessage = "report_plafond_jour: 1";
    };
    await passage();
    expect(h.etat.jobs.find((j) => j.id === "j-queued")?.status).toBe("queued");
    expect(h.etat.retires).toEqual([]);
  });
});
