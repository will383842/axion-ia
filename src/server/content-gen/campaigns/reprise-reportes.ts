// Reprise d'une campagne : la mise en pause a retiré de la file les entrées de ses articles reportés
// pour budget. On les y remet ici, après la transaction de reprise. Ne lève jamais : la reprise est
// déjà faite, et le balayage de l'orchestrateur reste le filet.

import { Queue } from "bullmq";
import { prisma } from "@/lib/prisma";
import { readContentGenConfig } from "@/server/actions/content-gen/_settings";
import { debutJourParis } from "@/server/content-gen/plan-365/jour";
import { plafondArticlesDuJour } from "@/server/content-gen/queue/plafond-articles-jour";
import type { PolitiquesRelecture } from "@/server/content-gen/quality/relecture-obligatoire";
import { CONTENT_GEN_JOB_OPTIONS } from "@/server/content-gen/queue/job-options";
import { estLancementManuel } from "@/server/content-gen/queue/marque-lancement-manuel";
import {
  lireReportesBudget,
  lireReveilsDuLendemain,
} from "@/server/content-gen/queue/reportes-budget";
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
  type DailyGenerationCap,
} from "@/server/content-gen/scheduler/anti-burst";

const HEURE = 3_600_000;
/** Attente maximale de l'écran : Redis coupé, la remise en file continue seule à son retour. */
const ATTENTE_MAX_MS = 10_000;

/** 7 h à Paris le jour qui commence à `minuit`, les deux jours de changement d'heure compris. */
function septHeuresParis(minuit: Date): number {
  const t = minuit.getTime() + 7 * HEURE;
  const heure = Number(
    new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris",
      hour: "2-digit",
      hourCycle: "h23",
    })
      .format(new Date(t))
      .slice(0, 2),
  );
  return t + (7 - heure) * HEURE;
}

/** Pause, annulation ou archivage pendant la reprise : les entrées posées ne doivent pas rester. */
async function retirerSiArretee(campaignId: string, queue: Queue, cles: string[]): Promise<void> {
  if (cles.length === 0) return;
  const c = await prisma.coverageCampaign.findUnique({
    where: { id: campaignId },
    select: { status: true, archivedAt: true },
  });
  // Terminée par sa date : ses articles reportés restent en file, c'est voulu.
  if (c && !c.archivedAt && (c.status === "running" || c.status === "completed")) return;
  for (const cle of cles) {
    try {
      await (await queue.getJob(cle))?.remove();
    } catch {
      // Entrée déjà prise ou retirée par la mise en pause.
    }
  }
}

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

/**
 * `enFile` : une entrée vivante porte déjà cet article (génération ou réécriture). `manuel` : marque
 * de lancement à la main lue dans les entrées retirées ici, pour la remettre sur la neuve.
 */
async function dejaEnFile(
  queue: Queue,
  jobId: string,
  reecritures: number,
): Promise<{ enFile: boolean; manuel: boolean }> {
  let manuel = false;
  for (const cle of [`gen-${jobId}`, `content-gen-improve-${reecritures}-${jobId}`]) {
    const entree = await queue.getJob(cle);
    if (!entree) continue;
    const etat = (await entree.getState()) as BullJobState;
    if (resolveReenqueueAction(etat) === "skip-in-flight") return { enFile: true, manuel };
    manuel ||= (entree.data as { lancementManuel?: unknown } | undefined)?.lancementManuel === true;
    await entree.remove();
  }
  return { enFile: false, manuel };
}

/**
 * Remet en file les articles reportés d'une campagne reprise, sans dépasser le plafond d'articles
 * d'un jour : ce qui ne tient pas aujourd'hui est programmé les jours suivants, à partir de 7 h.
 * Le budget en argent reste tenu par la réservation du worker. Rend le nombre d'entrées posées, au
 * plus tard après dix secondes.
 */
export async function remettreEnFileReportes(
  campaignId: string,
  maintenant: Date = new Date(),
): Promise<number> {
  const compte = { posees: 0 };
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    remettre(campaignId, maintenant, compte),
    new Promise<void>((fin) => {
      minuterie = setTimeout(fin, ATTENTE_MAX_MS);
    }),
  ]);
  clearTimeout(minuterie);
  return compte.posees;
}

async function remettre(
  campaignId: string,
  maintenant: Date,
  compte: { posees: number },
): Promise<void> {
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
    if (jobs.length === 0) return;
    const queue = getContentGenQueue();
    if (!queue) return;
    const cles: string[] = [];

    const debut = debutJourParis(maintenant);
    const [plafond, politiques, consommes, reportes, reveils] = await Promise.all([
      readContentGenConfig<DailyGenerationCap>(
        "daily_generation_cap",
        DEFAULT_DAILY_GENERATION_CAP,
      ),
      readContentGenConfig<PolitiquesRelecture>("policies", {}),
      countConsumedToday(debut),
      lireReportesBudget(debut),
      lireReveilsDuLendemain(debut),
    ]);
    const cap = plafondArticlesDuJour(plafond, politiques);
    // Créés avant aujourd'hui : déduits du jour par l'orchestrateur, ils prennent une place.
    // Créés aujourd'hui : déjà dans les consommés, ils n'en prennent pas une seconde.
    const aPlacer = (j: (typeof jobs)[number]) =>
      j.createdAt < debut && !(j.retryCount > 0 && j.updatedAt >= debut);
    const propres = new Set(jobs.filter(aPlacer).map((j) => j.id));
    const ailleurs = (ids: Iterable<string>) => [...ids].filter((id) => !propres.has(id)).length;
    // Déjà comptés aujourd'hui puis reportés : ils prennent aussi une place demain.
    const demain = ailleurs(reveils);
    let jour = 0;
    // Étalés au rythme du plafond COMMUN, pas à celui de la campagne : ces articles sont déduits du
    // plafond commun, un étalement plus lent freinerait toutes les autres campagnes des jours durant.
    // Les reportés en attente des AUTRES campagnes prennent aussi les jours suivants : `place` peut
    // être négative, sinon chaque reprise du jour reprogrammerait un plafond entier le lendemain.
    let place =
      Math.max(0, cap - consommes.consumedToday - reportes.ecrits) - ailleurs(reportes.enAttente);

    for (const job of jobs) {
      try {
        const { enFile, manuel } = await dejaEnFile(queue, job.id, job.qualityImprovementAttempts);
        if (!aPlacer(job) && enFile) continue;
        if (aPlacer(job)) {
          while (place <= 0) {
            jour += 1;
            place += jour === 1 ? cap - demain : cap;
          }
          place -= 1;
          // Une entrée déjà là garde sa place, sans doublon.
          if (enFile) continue;
        }
        let delay = 0;
        if (aPlacer(job) && jour > 0) {
          const matin = debutJourParis(new Date(debut.getTime() + (jour * 24 + 12) * HEURE));
          delay =
            septHeuresParis(matin) + etalementReveilMinutes(job.id) * 60_000 - maintenant.getTime();
        }
        await queue.add(
          "generate",
          {
            contentGenJobId: job.id,
            contentType: job.contentType,
            targetSearchIntent: job.targetSearchIntent,
            inputPayload: job.inputPayload,
            ...(manuel || (await estLancementManuel(queue, job.id, null))
              ? { lancementManuel: true }
              : {}),
          },
          { jobId: `gen-${job.id}`, ...(delay > 0 ? { delay } : {}) },
        );
        compte.posees += 1;
        cles.push(`gen-${job.id}`);
      } catch (err) {
        console.warn(
          `[reprise] article reporté non remis en file job=${job.id}:`,
          err instanceof Error ? err.message : err,
        );
      }
    }
    await retirerSiArretee(campaignId, queue, cles);
  } catch (err) {
    console.warn(
      `[reprise] articles reportés non remis en file campagne=${campaignId}:`,
      err instanceof Error ? err.message : err,
    );
  }
}
