/**
 * Worker BullMQ — réécriture quotidienne des articles « cas » (`case_study_local`) refusés par
 * le contrôle `analyserArticleCas`. File `cas-reecriture`, charge `{ tick }`.
 *
 * ÉTEINT PAR DÉFAUT : sans `CAS_REECRITURE_ACTIVE="true"` exact, la tâche sort AVANT toute
 * lecture de base, de Redis ou de Claude — `file-reecriture-cas-io` n'est même pas chargé.
 * La décision « une seule réécriture par jour » reste dans le module pur
 * (`executerFileReecritureCas`, quota atomique) : ce worker ne la duplique pas.
 *
 * Marqueur de déploiement (`grep` dans le conteneur du worker) : `file-reecriture-cas-worker`.
 */
import { Worker, type Job } from "bullmq";

import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import { reecritureCasActive, type ResultatFileCas } from "./file-reecriture-cas";

export const CAS_REECRITURE_QUEUE_NAME = "cas-reecriture";

/** La charge ne porte qu'un horodatage : aucune donnée d'article dans la file. */
export interface FileReecritureCasJobData {
  readonly tick?: string;
}

export async function runReecritureCasJob(
  _job: Pick<Job<FileReecritureCasJobData>, "data">,
): Promise<ResultatFileCas> {
  if (!reecritureCasActive(process.env)) return { statut: "desactive", resultats: [], coutUsd: 0 };
  // Chargé UNIQUEMENT quand la file est allumée : éteinte, le passage ne touche ni Prisma ni Redis.
  const { lancerFileReecritureCas } = await import("./file-reecriture-cas-io");
  const resultat = await lancerFileReecritureCas();
  // Des nombres et des statuts seulement dans le journal.
  // eslint-disable-next-line no-console
  console.log(
    `[file-reecriture-cas-worker] statut=${resultat.statut} cout=${resultat.coutUsd.toFixed(4)} USD`,
  );
  return resultat;
}

let workerInstance: Worker<FileReecritureCasJobData> | null = null;

export function startFileReecritureCasWorker(): Worker<FileReecritureCasJobData> {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — file-reecriture-cas-worker cannot start");
  workerInstance = new Worker<FileReecritureCasJobData>(
    CAS_REECRITURE_QUEUE_NAME,
    runReecritureCasJob,
    {
      connection: { url: redisUrl },
      concurrency: 1,
      // Une réécriture peut appeler un modèle : la tâche doit survivre au-delà du lock par défaut.
      lockDuration: 300_000,
      removeOnComplete: { count: 50 },
      removeOnFail: { count: 100 },
    },
  );
  workerInstance.on("failed", (job, err) => {
    console.error(`[file-reecriture-cas-worker] job ${job?.id} failed: ${err.name}`);
    captureWorkerError("file-reecriture-cas", CAS_REECRITURE_QUEUE_NAME, job, err);
  });
  return workerInstance;
}
