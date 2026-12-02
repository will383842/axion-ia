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

/** La charge porte un horodatage et, pour un passage forcé, des slugs : aucune donnée d'article. */
export interface FileMajArticlesJobData {
  readonly tick?: string;
  /** Passage ciblé forcé : slugs (liste remplaçant la liste fermée pour ce passage). */
  readonly slugs?: ReadonlyArray<string>;
}

const SLUG_VALIDE = /^[a-z0-9][a-z0-9-]{0,199}$/;

/** Slugs forcés propres : chaînes valides seulement, sans doublon, 100 au plus. */
export function slugsForcesDe(data: FileMajArticlesJobData | undefined): string[] {
  const brut = Array.isArray(data?.slugs) ? data.slugs : [];
  return [
    ...new Set(brut.filter((s): s is string => typeof s === "string" && SLUG_VALIDE.test(s))),
  ].slice(0, 100);
}

export async function runMajArticlesJob(
  job: Pick<Job<FileMajArticlesJobData>, "data">,
): Promise<ResultatFileMaj> {
  if (!majArticlesActive(process.env)) return { statut: "desactive", resultats: [], coutUsd: 0 };
  // Chargé UNIQUEMENT quand la file est allumée : éteinte, le passage ne touche ni Prisma ni Redis.
  const { lancerFileMajArticles } = await import("./file-maj-articles-io");
  const resultat = await lancerFileMajArticles(new Date(), slugsForcesDe(job.data));
  // Une ligne par article : slug, statut, NOM d'erreur, nombre de problèmes, coût. Ni texte
  // d'article, ni message d'erreur, ni clé.
  for (const a of resultat.resultats) {
    // eslint-disable-next-line no-console
    console.log(
      `[file-maj-articles-worker] slug=${a.slug} statut=${a.statut} etape=${a.etape} erreur=${a.erreur ?? "-"} problemes=${a.problemes?.length ?? 0} cout=${a.coutUsd.toFixed(4)}`,
    );
  }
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
