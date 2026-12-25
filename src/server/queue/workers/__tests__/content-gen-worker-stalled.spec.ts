// @vitest-environment node
/**
 * Abandon « stalled » de BullMQ : le processus est mort deux fois en traitant le job, BullMQ le
 * déclare `failed` SANS passer par le `catch` du traitement. Rien n'était écrit en base : le job
 * restait « en cours » environ une heure. L'écouteur `failed` doit maintenant écrire l'échec, sans
 * jamais écraser un job déjà terminé ni faire tomber le processus.
 *
 * Fausse base : `updateMany` applique la condition de statut, comme la vraie.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const etat = {
    ecouteurs: {} as Record<string, (...a: unknown[]) => unknown>,
    ligne: { id: "job-1", status: "running" } as { id: string; status: string },
    ecritures: [] as Array<{ where: Record<string, unknown>; data: Record<string, unknown> }>,
    registre: 0.5 as number,
    updateManyEchoue: false,
    fiche: null as null | { status: string; reviewNotes: string | null; reviewedBy: string | null },
  };
  const updateMany = vi.fn(
    async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
      if (etat.updateManyEchoue) throw new Error("base indisponible");
      etat.ecritures.push(a);
      const st = a.where["status"] as { in?: string[] } | string | undefined;
      const ok =
        a.where["id"] === etat.ligne.id &&
        (typeof st === "string"
          ? etat.ligne.status === st
          : st?.in
            ? st.in.includes(etat.ligne.status)
            : true);
      if (ok) Object.assign(etat.ligne, a.data);
      return { count: ok ? 1 : 0 };
    },
  );
  const ficheUpdateMany = vi.fn(
    async (a: { where: { status: string }; data: Record<string, unknown> }) => {
      const f = etat.fiche;
      if (!f || f.status !== a.where.status) return { count: 0 };
      Object.assign(f, a.data);
      return { count: 1 };
    },
  );
  const prisma = new Proxy(
    { contentGenJob: { updateMany }, reviewQueue: { updateMany: ficheUpdateMany } } as Record<
      string,
      unknown
    >,
    {
      get(cible, nom: string) {
        if (nom in cible) return cible[nom];
        return new Proxy(
          {},
          {
            get: (_t, m: string) => async () =>
              m === "count" ? 0 : m.startsWith("findMany") ? [] : null,
          },
        );
      },
    },
  );
  return { etat, updateMany, prisma };
});

vi.mock("bullmq", () => {
  class Worker {
    constructor() {}
    on(nom: string, fn: (...a: unknown[]) => unknown) {
      h.etat.ecouteurs[nom] = fn;
      return this;
    }
    close() {
      return Promise.resolve();
    }
  }
  class Queue {
    add() {
      return Promise.resolve();
    }
  }
  class UnrecoverableError extends Error {}
  class DelayedError extends Error {}
  return { Worker, Queue, UnrecoverableError, DelayedError };
});
vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/server/content-gen/shared/generation-log", () => ({
  logStep: vi.fn(async () => undefined),
  logStepError: vi.fn(async () => undefined),
  logGeneration: vi.fn(async () => undefined),
}));
vi.mock("@/server/content-gen/providers/blog-claude-ledger", () => ({
  coutCumuleJobUsd: async () => h.etat.registre,
}));
vi.mock("@/server/content-gen/chaine/branchement/repli-depot-io", () => ({
  NOM_TACHE_RELECTURE: "chaine-relecture",
  replierEnRelectureHumaine: vi.fn(async () => undefined),
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/server/content-gen/queue/reservation-jour-io", () => ({
  portReservationJourReel: () => ({
    reserver: async () => 0,
    liberer: async () => undefined,
    depenseDuJour: async () => 0,
  }),
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: async () => ({ active: false }),
}));
vi.mock("@/server/content-gen/kb-health", () => ({
  assertKbReady: async () => undefined,
  KbNotReadyError: class extends Error {},
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (_k: string, def: unknown) => def,
}));
vi.mock("@/server/content-gen/shared/content-gen-alerts", () => ({
  alertKbNotReady: vi.fn(),
  alertBatchFail: vi.fn(),
  alertNewReview: vi.fn(),
  alertReportsMax: vi.fn(),
}));
vi.mock("./../content-quality-improver-worker", () => ({ addQualityLoopSpend: vi.fn() }));
vi.mock("../lib-report-borne", () => ({ reporterBorne: vi.fn(async () => undefined) }));

import { startContentGenWorker } from "../content-gen-worker";
import { logStepError } from "@/server/content-gen/shared/generation-log";
import { PREFIXE_INTERROMPU_FIGE } from "@/server/content-gen/plan-365/reprise";

const MSG_STALLED = "job stalled more than allowable limit";
const jobBull = (name = "generate") => ({
  id: "gen-job-1",
  name,
  attemptsMade: 1,
  opts: { attempts: 3 },
  data: { contentGenJobId: "job-1" },
});
const echec = (job: unknown, err: unknown) => h.etat.ecouteurs["failed"]!(job, err);
const attendre = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  process.env.REDIS_URL = "redis://localhost:6379";
  h.etat.ligne = { id: "job-1", status: "running" };
  h.etat.ecritures.length = 0;
  h.etat.registre = 0.5;
  h.etat.updateManyEchoue = false;
  h.etat.fiche = null;
  startContentGenWorker();
});

describe("abandon « stalled » dans l'écouteur failed", () => {
  it("job en cours : failed + motif figé + coût + date de fin, et une trace", async () => {
    echec(jobBull(), new Error(MSG_STALLED));
    await attendre();

    expect(h.etat.ecritures).toHaveLength(1);
    const { where, data } = h.etat.ecritures[0]!;
    expect((where["status"] as { in: string[] }).in).toEqual(
      expect.arrayContaining(["queued", "running", "generating_text", "quality_improving"]),
    );
    expect((where["status"] as { in: string[] }).in).not.toContain("published");
    expect(data["status"]).toBe("failed");
    expect(String(data["errorMessage"]).startsWith(PREFIXE_INTERROMPU_FIGE)).toBe(true);
    expect(data["costUsd"]).toBe(0.5);
    expect(data["completedAt"]).toBeInstanceOf(Date);
    expect(h.etat.ligne.status).toBe("failed");
    expect(logStepError).toHaveBeenCalledTimes(1);
  });

  it.each(["published", "cancelled", "needs_review", "failed"])(
    "job déjà %s : inchangé, aucune trace",
    async (statut) => {
      h.etat.ligne.status = statut;
      echec(jobBull(), new Error(MSG_STALLED));
      await attendre();

      expect(h.etat.ligne.status).toBe(statut);
      expect(logStepError).not.toHaveBeenCalled();
    },
  );

  it("sans dépense au registre : pas de costUsd écrit", async () => {
    h.etat.registre = 0;
    echec(jobBull(), new Error(MSG_STALLED));
    await attendre();
    expect(h.etat.ecritures[0]!.data).not.toHaveProperty("costUsd");
  });

  it("autre erreur : aucune écriture en base (comportement actuel)", async () => {
    echec(jobBull(), new Error("Provider timeout"));
    await attendre();
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(logStepError).not.toHaveBeenCalled();
  });

  it("tâche de relecture : inchangée, jamais écrite par ce chemin", async () => {
    echec(jobBull("chaine-relecture"), new Error(MSG_STALLED));
    await attendre();
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(logStepError).not.toHaveBeenCalled();
  });

  it("une panne de base dans l'écouteur ne fait jamais tomber le processus", async () => {
    h.etat.updateManyEchoue = true;
    expect(() => echec(jobBull(), new Error(MSG_STALLED))).not.toThrow();
    await attendre();
    expect(logStepError).not.toHaveBeenCalled();
  });
});

describe("abandon « stalled » : la fiche d'une demande de modifications revient à la relecture", () => {
  it("needs_edits → pending, consigne conservée, relecteur effacé, jamais approved", async () => {
    h.etat.fiche = { status: "needs_edits", reviewNotes: "Ajoutez un exemple.", reviewedBy: "u1" };
    echec(jobBull(), new Error(MSG_STALLED));
    await attendre();
    expect(h.etat.ligne.status).toBe("failed");
    expect(h.etat.fiche).toMatchObject({
      status: "pending",
      reviewNotes: "Ajoutez un exemple.",
      reviewedBy: null,
      reviewedAt: null,
    });
  });

  it("job déjà terminé (count 0) : la fiche n'est pas touchée", async () => {
    h.etat.ligne.status = "published";
    h.etat.fiche = { status: "needs_edits", reviewNotes: "x", reviewedBy: "u1" };
    echec(jobBull(), new Error(MSG_STALLED));
    await attendre();
    expect(h.etat.fiche.status).toBe("needs_edits");
  });
});

describe("écouteur stalled", () => {
  it("journalise l'identifiant de la tâche, sans rien écrire en base", () => {
    expect(h.etat.ecouteurs["stalled"]).toBeTypeOf("function");
    h.etat.ecouteurs["stalled"]!("gen-job-1");
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("gen-job-1"));
    expect(h.updateMany).not.toHaveBeenCalled();
  });
});

describe("ce que les reprises font du motif écrit", () => {
  it("reprise du plan 365 : job figé reprenable ; drain générique : repris, dans la limite de retryCount", async () => {
    const { diagnostiquerJobPlan } = await import("@/server/content-gen/plan-365/reprise");
    const { isAutoRetryable } = await import("@/server/content-gen/recovery/failure-classifier");
    echec(jobBull(), new Error(MSG_STALLED));
    await attendre();
    const msg = String(h.etat.ecritures[0]!.data["errorMessage"]);

    const diag = diagnostiquerJobPlan({
      status: "failed",
      errorMessage: msg,
      retryCount: 0,
    } as never);
    expect(diag).toMatchObject({ reprenable: true, categorie: "interrompu_fige" });
    // Le drain générique classe ce préfixe « transitoire » (comme avant la PR : un job hors plan
    // abandonné par la file était remis en file) ; retryCount au maximum n'est pas relancé.
    expect(isAutoRetryable(msg, 0, 3)).toBe(true);
    expect(isAutoRetryable(msg, 3, 3)).toBe(false);
  });
});
