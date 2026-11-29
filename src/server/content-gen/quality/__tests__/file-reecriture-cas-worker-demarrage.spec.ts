// @vitest-environment node
/**
 * Démarrage du worker de la file `cas-reecriture` (relecture PR #2630).
 *
 * La tâche quotidienne est planifiée par `bootRepeatableJobs()`, mais un
 * répétable sans consommateur ne fait que remplir Redis : personne ne le voit
 * et rien ne le signale. Ce test épingle donc le branchement du process worker :
 *  · `startFileReecritureCasWorker()` construit un Worker sur `cas-reecriture`,
 *    avec `runReecritureCasJob` comme processeur et une concurrence de 1 ;
 *  · deux appels ne créent qu'une instance (le module mémorise la sienne) ;
 *  · sans `REDIS_URL`, le démarrage échoue explicitement au lieu de rester muet ;
 *  · un job en échec remonte à Sentry ;
 *  · le point d'entrée `queue/worker.ts` appelle bien le démarrage.
 *
 * Pas d'arrêt dédié : `worker.ts` garde le Worker dans sa liste et le ferme au
 * shutdown du process (`w.close()` sur SIGTERM/SIGINT).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

interface WorkerEspion {
  nom: string;
  processeur: unknown;
  options: unknown;
  ecouteurs: Map<string, (...args: unknown[]) => void>;
}

const m = vi.hoisted(() => ({
  workers: [] as WorkerEspion[],
  capture: vi.fn(),
}));

vi.mock("bullmq", () => {
  class Worker {
    constructor(nom: string, processeur: unknown, options: unknown) {
      m.workers.push({ nom, processeur, options, ecouteurs: new Map() });
    }
    on(evenement: string, ecouteur: (...args: unknown[]) => void) {
      m.workers.at(-1)!.ecouteurs.set(evenement, ecouteur);
      return this;
    }
  }
  return { Worker };
});
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: m.capture }));
vi.mock("../file-reecriture-cas-io", () => ({ lancerFileReecritureCas: vi.fn() }));

beforeEach(() => {
  m.workers.length = 0;
  m.capture.mockReset();
  vi.resetModules();
  vi.stubEnv("REDIS_URL", "redis://localhost:6379");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const charger = () => import("../file-reecriture-cas-worker");

describe("démarrage du worker de réécriture des cas", () => {
  it("construit un Worker sur `cas-reecriture`, concurrence 1, avec son processeur", async () => {
    const { CAS_REECRITURE_QUEUE_NAME, runReecritureCasJob, startFileReecritureCasWorker } =
      await charger();

    const worker = startFileReecritureCasWorker();

    expect(CAS_REECRITURE_QUEUE_NAME).toBe("cas-reecriture");
    expect(m.workers).toHaveLength(1);
    expect(m.workers[0]!.nom).toBe("cas-reecriture");
    expect(m.workers[0]!.processeur).toBe(runReecritureCasJob);
    expect(m.workers[0]!.options).toMatchObject({
      connection: { url: "redis://localhost:6379" },
      concurrency: 1,
    });
    expect(worker).toBeDefined();
  });

  it("deux appels ne démarrent qu'un seul worker (instance mémorisée)", async () => {
    const { startFileReecritureCasWorker } = await charger();

    const premier = startFileReecritureCasWorker();
    const second = startFileReecritureCasWorker();

    expect(second).toBe(premier);
    expect(m.workers).toHaveLength(1);
  });

  it("sans REDIS_URL : refus explicite, aucun worker silencieux", async () => {
    vi.stubEnv("REDIS_URL", "");
    const { startFileReecritureCasWorker } = await charger();

    expect(() => startFileReecritureCasWorker()).toThrow(/REDIS_URL not set/);
    expect(m.workers).toHaveLength(0);
  });

  it("un job en échec est remonté à Sentry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { startFileReecritureCasWorker } = await charger();
    startFileReecritureCasWorker();

    const ecouteur = m.workers[0]!.ecouteurs.get("failed");
    expect(ecouteur).toBeTypeOf("function");
    const job = { id: "job-1" };
    const erreur = new Error("boum");
    ecouteur!(job, erreur);

    expect(m.capture).toHaveBeenCalledWith("file-reecriture-cas", "cas-reecriture", job, erreur);
  });
});

describe("enregistrement au démarrage du process worker", () => {
  it("`queue/worker.ts` importe et appelle startFileReecritureCasWorker()", () => {
    const source = readFileSync(join(process.cwd(), "src/server/queue/worker.ts"), "utf8");

    expect(source).toContain(
      'import { startFileReecritureCasWorker } from "@/server/content-gen/quality/file-reecriture-cas-worker";',
    );
    expect(source).toContain("startFileReecritureCasWorker(),");
  });
});
