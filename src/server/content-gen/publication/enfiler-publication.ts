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

/** Redis coupé : BullMQ garde les commandes en attente ; sans délai l'action ne rendrait jamais la main. */
const DELAI_FILE_MS = 8000;
export function avecDelai<T>(p: Promise<T>, quoi: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(
      () => reject(new Error(`redis_delai : ${quoi} sans réponse en ${DELAI_FILE_MS} ms`)),
      DELAI_FILE_MS,
    );
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (err: unknown) => {
        clearTimeout(t);
        reject(err);
      },
    );
  });
}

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

/** Une erreur « Redis injoignable » (absent ou sans réponse) : inutile d'insister sur la suite d'un lot. */
export function estErreurRedisIndisponible(e: unknown): boolean {
  const cause = e instanceof Error ? e.cause : undefined;
  const m = (x: unknown): string => (x instanceof Error ? x.message : "");
  return /^redis_(delai|absent)/.test(m(e)) || /^redis_(delai|absent)/.test(m(cause));
}

/**
 * Vrai si un job de publication est encore vivant pour cette fiche (en attente, actif, différé).
 * Lève `redis_delai` / `redis_absent` si la file ne répond pas : l'appelant ne doit alors rien enfiler.
 */
export async function publicationEnVol(reviewQueueId: string): Promise<boolean> {
  const queue = getPublishQueue();
  if (!queue) throw new Error("redis_absent : file de publication injoignable");
  const existing = await avecDelai(queue.getJob(`publish-${reviewQueueId}`), "getJob");
  if (!existing) return false;
  const etat = await avecDelai(existing.getState(), "getState");
  return resolveReenqueueAction(etat) === "skip-in-flight";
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
  forcer = false,
  derogationTotale = false,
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
  const existing = await avecDelai(queue.getJob(bullJobId), "getJob");
  const etat = existing ? await avecDelai(existing.getState(), "getState") : null;
  const action = resolveReenqueueAction(etat);
  if (action === "remove-then-enqueue" && existing) await avecDelai(existing.remove(), "remove");
  // `forcer` (C52) et `derogationTotale` : posés seulement s'ils sont vrais, la forme de la charge
  // ne change pas sinon. La dérogation n'a de sens qu'avec `forcer`.
  const charge = {
    reviewQueueId,
    promoteToTier1,
    ...(forcer ? { forcer: true } : {}),
    ...(forcer && derogationTotale ? { derogationTotale: true } : {}),
  };
  if (action === "skip-in-flight") {
    // Un job encore en attente (plafond, fenêtre) garde son report mais reçoit la dérogation.
    if (forcer && derogationTotale && existing) {
      await avecDelai(existing.updateData(charge), "updateData");
    }
    return;
  }
  await avecDelai(queue.add("publish", charge, { jobId: bullJobId }), "add");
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
