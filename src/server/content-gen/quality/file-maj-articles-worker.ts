/**
 * Worker BullMQ — mise à jour ciblée, par liste fermée de slugs, d'articles de blog publiés.
 * File `maj-articles`, charge `{ tick }`.
 *
 * ÉTEINT PAR DÉFAUT : sans `MAJ_ARTICLES_ACTIVE="true"` exact, la tâche sort AVANT toute
 * lecture de base, de Redis ou de Claude — `file-maj-articles-io` n'est même pas chargé.
 * Le rythme (`MAJ_ARTICLES_PAR_JOUR`) et le quota atomique restent dans le module pur.
 *
 * Marqueur de déploiement (`grep` dans le conteneur du worker) : `file-maj-articles-worker`.
 */
import { Worker, type Job } from "bullmq";

import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import { majArticlesActive, type ResultatFileMaj } from "./file-maj-articles";

export const MAJ_ARTICLES_QUEUE_NAME = "maj-articles";

/** La charge ne porte qu'un horodatage : aucune donnée d'article dans la file. */
export interface FileMajArticlesJobData {
  readonly tick?: string;
}

export async function runMajArticlesJob(
  _job: Pick<Job<FileMajArticlesJobData>, "data">,
): Promise<ResultatFileMaj> {
  if (!majArticlesActive(process.env)) return { statut: "desactive", resultats: [], coutUsd: 0 };
  // Chargé UNIQUEMENT quand la file est allumée : éteinte, le passage ne touche ni Prisma ni Redis.
  const { lancerFileMajArticles } = await import("./file-maj-articles-io");
  const resultat = await lancerFileMajArticles();
  // Des nombres et des statuts seulement dans le journal.
  // eslint-disable-next-line no-console
  console.log(
    `[file-maj-articles-worker] statut=${resultat.statut} cout=${resultat.coutUsd.toFixed(4)} USD`,
  );
  return resultat;
}

let workerInstance: Worker<FileMajArticlesJobData> | null = null;

export function startFileMajArticlesWorker(): Worker<FileMajArticlesJobData> {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — file-maj-articles-worker cannot start");
  workerInstance = new Worker<FileMajArticlesJobData>(MAJ_ARTICLES_QUEUE_NAME, runMajArticlesJob, {
    connection: { url: redisUrl },
    concurrency: 1,
    // Une réécriture peut appeler un modèle : la tâche doit survivre au-delà du lock par défaut.
    lockDuration: 300_000,
    removeOnComplete: { count: 50 },
    removeOnFail: { count: 100 },
  });
  workerInstance.on("failed", (job, err) => {
    console.error(`[file-maj-articles-worker] job ${job?.id} failed: ${err.name}`);
    captureWorkerError("file-maj-articles", MAJ_ARTICLES_QUEUE_NAME, job, err);
  });
  return workerInstance;
}
