/**
 * Worker BullMQ — instantané hebdomadaire des cohortes de la porte qualité (Q12).
 * File `content-cohortes`, charge `{ tick }`. ÉTEINT PAR DÉFAUT : sans
 * `CONTENT_PORTE_COHORTES="true"` exact, la tâche sort AVANT toute lecture de base.
 *
 * Le worker ne lit que des données déjà collectées (Search Console du pilotage P4/P5,
 * routes blog, verdicts Q10) et écrit une ligne `porte_cohortes` par semaine complète.
 * Fenêtre app/worker (AGENTS.md) : une table absente (P2021/P2022) fait SAUTER la tâche,
 * sans échec ; une table Search Console absente rend seulement les mesures « indisponibles ».
 *
 * Marqueur de déploiement (`grep` dans le conteneur du worker) : `content-cohortes-worker`.
 */
import { Worker, type Job } from "bullmq";

import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import type { PorteCohortesJobData } from "@/server/queue/types";
import { cohortesActives } from "@/server/content-gen/porte-qualite/cohortes";
import { buildStub, estTableAbsente } from "@/server/seo-pilotage/interrupteur";

export const CONTENT_COHORTES_QUEUE_NAME = "content-cohortes";

export type IssueCohortes =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly semaines: number;
      readonly ecrites: number;
      readonly gscIndisponibles: number;
    };

export async function runContentCohortesJob(
  _job: Pick<Job<PorteCohortesJobData>, "data">,
): Promise<IssueCohortes> {
  if (!cohortesActives(process.env)) return { issue: "saute", motif: "interrupteur_eteint" };
  if (buildStub()) return { issue: "saute", motif: "stub" };
  try {
    const { executerInstantaneCohortes } =
      await import("@/server/content-gen/porte-qualite-cohortes-io");
    const bilan = await executerInstantaneCohortes();
    // Des nombres seulement dans le journal.
    console.log(
      `[content-cohortes-worker] ${bilan.ecrites}/${bilan.semaines} cohorte(s) écrite(s), ` +
        `${bilan.gscIndisponibles} sans Search Console`,
    );
    return {
      issue: "fait",
      semaines: bilan.semaines,
      ecrites: bilan.ecrites,
      gscIndisponibles: bilan.gscIndisponibles,
    };
  } catch (err) {
    if (estTableAbsente(err)) {
      console.warn(
        "[content-cohortes-worker] sauté : table absente (migration pas encore passée).",
      );
      return { issue: "saute", motif: "tables_absentes" };
    }
    throw err;
  }
}

let workerInstance: Worker<PorteCohortesJobData> | null = null;

export function startContentCohortesWorker(): Worker<PorteCohortesJobData> {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — content-cohortes-worker cannot start");
  workerInstance = new Worker<PorteCohortesJobData>(
    CONTENT_COHORTES_QUEUE_NAME,
    runContentCohortesJob,
    {
      connection: { url: redisUrl },
      concurrency: 1,
      lockDuration: 300_000,
      removeOnComplete: { count: 50 },
      removeOnFail: { count: 100 },
    },
  );
  workerInstance.on("failed", (job, err) => {
    console.error(`[content-cohortes-worker] job ${job?.id} failed: ${err.name}`);
    captureWorkerError("content-cohortes", CONTENT_COHORTES_QUEUE_NAME, job, err);
  });
  return workerInstance;
}
