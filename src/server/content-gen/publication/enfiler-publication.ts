/**
 * Envoi d'une fiche approuvée dans la file de publication (`content-publish`).
 *
 * Module SANS « use server » : testable et réutilisable (action d'approbation,
 * rattrapage des fiches approuvées jamais enfilées).
 *
 * Pourquoi la compensation : le worker de publication saute toute fiche non
 * `approved` ; on ne peut donc pas enfiler AVANT d'approuver. Si l'envoi échoue
 * après l'approbation, la fiche resterait `approved` sans publication, à vie.
 * `annulerApprobationNonEnfilee` la remet `pending`, sans toucher une fiche
 * réapprouvée entre-temps (garde sur `reviewedAt`).
 */
import { Queue } from "bullmq";
import { CONTENT_GEN_JOB_OPTIONS } from "@/server/content-gen/queue/job-options";
import { resolveReenqueueAction } from "@/server/content-gen/queue/reenqueue-policy";

export const ERREUR_PUBLICATION_NON_ENFILEE = "publication_non_enfilee";

let publishQueue: Queue | null = null;
export function getPublishQueue(): Queue | null {
  if (publishQueue) return publishQueue;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return null;
  // `defaultJobOptions` partagées (retries + backoff), sinon défaut BullMQ = 1 tentative.
  publishQueue = new Queue("content-publish", {
    connection: { url: redisUrl },
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  return publishQueue;
}

/** Production réelle : NODE_ENV=production et base qui n'est pas le stub de build. */
export function estProductionReelle(env: NodeJS.ProcessEnv = process.env): boolean {
  return (
    env.NODE_ENV === "production" &&
    !!env.DATABASE_URL &&
    !env.DATABASE_URL.includes("stub.invalid")
  );
}

export async function enqueuePublish(
  reviewQueueId: string,
  promoteToTier1: boolean,
): Promise<void> {
  const queue = getPublishQueue();
  if (!queue) {
    if (estProductionReelle()) {
      throw new Error("redis_absent : file de publication injoignable en production");
    }
    // Dev sans Redis : on log et on continue.
    console.warn(
      `[review] publish queue indisponible (REDIS_URL absent) — review ${reviewQueueId} promote=${promoteToTier1} non enqueued.`,
    );
    return;
  }
  // Motif anti-zombie : un job `publish-<id>` terminé squatte la clé et BullMQ ignorerait l'`add`.
  const bullJobId = `publish-${reviewQueueId}`;
  const existing = await queue.getJob(bullJobId);
  const action = resolveReenqueueAction(existing ? await existing.getState() : null);
  if (action === "remove-then-enqueue" && existing) await existing.remove();
  if (action === "skip-in-flight") return;
  await queue.add("publish", { reviewQueueId, promoteToTier1 }, { jobId: bullJobId });
}

export interface PortAnnulationApprobation {
  reviewQueue: {
    updateMany(args: {
      where: { id: string; status: "approved"; reviewedBy: string; reviewedAt: Date };
      data: {
        status: "pending";
        reviewedBy: null;
        reviewedAt: null;
        reviewNotes: null;
      };
    }): Promise<{ count: number }>;
  };
}

/**
 * Remet la fiche en attente si — et seulement si — elle est encore telle que
 * notre approbation l'a laissée. Renvoie true si la compensation a eu lieu.
 */
export async function annulerApprobationNonEnfilee(
  db: PortAnnulationApprobation,
  p: { id: string; userId: string; reviewedAt: Date },
): Promise<boolean> {
  const r = await db.reviewQueue.updateMany({
    where: { id: p.id, status: "approved", reviewedBy: p.userId, reviewedAt: p.reviewedAt },
    data: { status: "pending", reviewedBy: null, reviewedAt: null, reviewNotes: null },
  });
  return r.count > 0;
}
