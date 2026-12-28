// Reprise d'une campagne : la mise en pause a retiré de la file les entrées de ses articles reportés
// pour budget. On les y remet ici, après la transaction de reprise. Ne lève jamais : la reprise est
// déjà faite, et le balayage de l'orchestrateur reste le filet.

import { Queue } from "bullmq";
import { prisma } from "@/lib/prisma";
import { readContentGenConfig } from "@/server/actions/content-gen/_settings";
import { debutJourParis } from "@/server/content-gen/plan-365/jour";
import {
  plafondGenerationEffectif,
  type PolitiquesRelecture,
} from "@/server/content-gen/quality/relecture-obligatoire";
import { CONTENT_GEN_JOB_OPTIONS } from "@/server/content-gen/queue/job-options";
import { lireReportesBudget } from "@/server/content-gen/queue/reportes-budget";
import {
  resolveReenqueueAction,
  type BullJobState,
} from "@/server/content-gen/queue/reenqueue-policy";
import {
  etalementReveilMinutes,
  PREFIXE_REPORT_BUDGET,
} from "@/server/content-gen/queue/reports-et-reservation";
import { countConsumedToday } from "@/server/content-gen/recovery/backlog-recovery";
import {
  DEFAULT_DAILY_GENERATION_CAP,
  resolveCapPerDay,
  type DailyGenerationCap,
} from "@/server/content-gen/scheduler/anti-burst";

const HEURE = 3_600_000;

let contentGenQueue: Queue | null = null;
function getContentGenQueue(): Queue | null {
  if (contentGenQueue) return contentGenQueue;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return null;
  contentGenQueue = new Queue("content-gen", {
    connection: { url: redisUrl },
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  return contentGenQueue;
}

/** Vrai si une entrée vivante porte déjà cet article (génération ou réécriture). */
async function dejaEnFile(queue: Queue, jobId: string, reecritures: number): Promise<boolean> {
  for (const cle of [`gen-${jobId}`, `content-gen-improve-${reecritures}-${jobId}`]) {
    const entree = await queue.getJob(cle);
    if (!entree) continue;
    const etat = (await entree.getState()) as BullJobState;
    if (resolveReenqueueAction(etat) === "skip-in-flight") return true;
    await entree.remove();
  }
  return false;
}

/**
 * Remet en file les articles reportés d'une campagne reprise, sans dépasser le plafond d'articles
 * d'un jour : ce qui ne tient pas aujourd'hui est programmé les jours suivants, à partir de 7 h.
 * Le budget en argent reste tenu par la réservation du worker. Rend le nombre d'entrées posées.
 */
export async function remettreEnFileReportes(
  campaignId: string,
  maintenant: Date = new Date(),
): Promise<number> {
  let posees = 0;
  try {
    const jobs = await prisma.contentGenJob.findMany({
      where: {
        campaignId,
        status: "queued",
        errorMessage: { startsWith: PREFIXE_REPORT_BUDGET },
      },
      orderBy: { createdAt: "asc" },
      take: 5000,
      select: {
        id: true,
        contentType: true,
        targetSearchIntent: true,
        inputPayload: true,
        createdAt: true,
        updatedAt: true,
        retryCount: true,
        qualityImprovementAttempts: true,
      },
    });
    if (jobs.length === 0) return 0;
    const queue = getContentGenQueue();
    if (!queue) return 0;

    const debut = debutJourParis(maintenant);
    const [plafond, politiques, campagne, consommes, reportes] = await Promise.all([
      readContentGenConfig<DailyGenerationCap>(
        "daily_generation_cap",
        DEFAULT_DAILY_GENERATION_CAP,
      ),
      readContentGenConfig<PolitiquesRelecture>("policies", {}),
      prisma.coverageCampaign.findUnique({
        where: { id: campaignId },
        select: { dailyArticles: true },
      }),
      countConsumedToday(debut),
      lireReportesBudget(debut),
    ]);
    const cap = plafondGenerationEffectif({ maxPerDay: resolveCapPerDay(plafond) }, politiques);
    const rythme = Math.max(1, Math.min(cap, campagne?.dailyArticles || cap));
    // Créés avant aujourd'hui : déduits du jour par l'orchestrateur, ils prennent une place.
    // Créés aujourd'hui : déjà dans les consommés, ils n'en prennent pas une seconde.
    const aPlacer = (j: (typeof jobs)[number]) =>
      j.createdAt < debut && !(j.retryCount > 0 && j.updatedAt >= debut);
    const autres = Math.max(0, reportes.total - jobs.filter(aPlacer).length);
    let jour = 0;
    let place = Math.max(0, Math.min(rythme, cap - consommes.consumedToday - autres));

    for (const job of jobs) {
      try {
        const enFile = await dejaEnFile(queue, job.id, job.qualityImprovementAttempts);
        if (!aPlacer(job) && enFile) continue;
        if (aPlacer(job)) {
          while (place <= 0) {
            jour += 1;
            place = rythme;
          }
          place -= 1;
          // Une entrée déjà là garde sa place, sans doublon.
          if (enFile) continue;
        }
        let delay = 0;
        if (aPlacer(job) && jour > 0) {
          const matin = debutJourParis(new Date(debut.getTime() + (jour * 24 + 12) * HEURE));
          delay =
            matin.getTime() +
            7 * HEURE +
            etalementReveilMinutes(job.id) * 60_000 -
            maintenant.getTime();
        }
        await queue.add(
          "generate",
          {
            contentGenJobId: job.id,
            contentType: job.contentType,
            targetSearchIntent: job.targetSearchIntent,
            inputPayload: job.inputPayload,
          },
          { jobId: `gen-${job.id}`, ...(delay > 0 ? { delay } : {}) },
        );
        posees += 1;
      } catch (err) {
        console.warn(
          `[reprise] article reporté non remis en file job=${job.id}:`,
          err instanceof Error ? err.message : err,
        );
      }
    }
  } catch (err) {
    console.warn(
      `[reprise] articles reportés non remis en file campagne=${campaignId}:`,
      err instanceof Error ? err.message : err,
    );
  }
  return posees;
}
