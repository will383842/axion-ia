/**
 * Worker BullMQ — analyse hebdomadaire de la chaîne éditoriale (C15, conception § 7.3).
 * File `chaine-analyse`, charge `{ tache, tick }`.
 *
 * ÉTEINT PAR DÉFAUT : sans `CONTENT_CHAINE_EDITORIALE="true"` exact, la tâche sort AVANT toute
 * lecture de base et tout appel de modèle. C'est l'interrupteur de la chaîne prévu au plan.
 *
 * Fenêtre app/worker (AGENTS.md, « DEUX conteneurs ») : une table absente (P2021/P2022) fait
 * SAUTER la tâche sans échec ; une `tache` inconnue est journalisée et IGNORÉE (D8b).
 * Des NOMBRES et des motifs fixes seulement dans les journaux : jamais un constat, un prompt ni
 * une donnée de contenu.
 *
 * Marqueur de déploiement (`grep` dans le conteneur du worker) : `content-chaine-analyse-worker`.
 */
import { Worker, type Job } from "bullmq";

import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import type { ChaineAnalyseJobData } from "@/server/queue/types";
import { analyseHebdoActive } from "@/server/content-gen/chaine/analyse-hebdo/interrupteur";
import { buildStub, estTableAbsente } from "@/server/seo-pilotage/interrupteur";

export const CHAINE_ANALYSE_QUEUE_NAME = "chaine-analyse";
export const TACHES_CHAINE_ANALYSE = ["chaine-analyse-hebdo"] as const;

export type IssueAnalyse =
  | { readonly issue: "ignoree" }
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly semaine: string; readonly propositions: number };

export async function runChaineAnalyseJob(
  job: Pick<Job<ChaineAnalyseJobData>, "data">,
): Promise<IssueAnalyse> {
  const tache: unknown = job.data?.tache;
  if (!(TACHES_CHAINE_ANALYSE as ReadonlyArray<unknown>).includes(tache)) {
    const vue = String(tache)
      .replace(/[^\w.-]/g, "?")
      .slice(0, 40);
    console.warn(`[content-chaine-analyse-worker] tâche inconnue ignorée : ${vue}`);
    return { issue: "ignoree" };
  }
  if (!analyseHebdoActive()) return { issue: "saute", motif: "interrupteur_eteint" };
  if (buildStub()) return { issue: "saute", motif: "stub" };

  try {
    const [{ prisma }, { tacheAnalyseHebdo }, { creerAppelAnalysteAnthropic }] = await Promise.all([
      import("@/lib/prisma"),
      import("@/server/content-gen/chaine/analyse-hebdo/tache"),
      import("@/server/content-gen/chaine/analyse-hebdo/appel-anthropic"),
    ]);
    const b = await tacheAnalyseHebdo({ prisma, appel: creerAppelAnalysteAnthropic() });
    switch (b.issue) {
      case "fait":
        console.log(
          `[content-chaine-analyse-worker] analyse ${b.semaine} : ${b.propositions} proposition(s), ${b.coutUsd.toFixed(4)} $`,
        );
        return { issue: "fait", semaine: b.semaine, propositions: b.propositions };
      case "deja_faite":
        console.log(`[content-chaine-analyse-worker] analyse ${b.semaine} déjà faite : saut.`);
        return { issue: "saute", motif: "deja_faite" };
      case "vide":
        console.log(`[content-chaine-analyse-worker] analyse ${b.semaine} : aucune matière.`);
        return { issue: "saute", motif: "aucune_matiere" };
      case "propositions_invalides":
        console.warn(
          `[content-chaine-analyse-worker] analyse ${b.semaine} : propositions invalides (${b.raison}), rien n'est écrit.`,
        );
        return { issue: "saute", motif: "propositions_invalides" };
      default:
        return { issue: "saute", motif: "issue_inconnue" };
    }
  } catch (err) {
    if (estTableAbsente(err)) {
      console.warn(
        "[content-chaine-analyse-worker] sauté : table absente (migration pas encore passée).",
      );
      return { issue: "saute", motif: "tables_absentes" };
    }
    throw err;
  }
}

let workerInstance: Worker<ChaineAnalyseJobData> | null = null;

export function startChaineAnalyseWorker(): Worker<ChaineAnalyseJobData> {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — content-chaine-analyse-worker cannot start");
  workerInstance = new Worker<ChaineAnalyseJobData>(
    CHAINE_ANALYSE_QUEUE_NAME,
    runChaineAnalyseJob,
    {
      connection: { url: redisUrl },
      // Une seule analyse à la fois : deux passages pour le même lundi écriraient des doublons.
      concurrency: 1,
      lockDuration: 300_000,
      removeOnComplete: { count: 50 },
      removeOnFail: { count: 100 },
    },
  );
  workerInstance.on("failed", (job, err) => {
    console.error(`[content-chaine-analyse-worker] job ${job?.id} failed: ${err.name}`);
    captureWorkerError("chaine-analyse", CHAINE_ANALYSE_QUEUE_NAME, job, err);
  });
  return workerInstance;
}
