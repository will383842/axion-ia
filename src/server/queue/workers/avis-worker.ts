/**
 * Worker BullMQ de la file `avis` (chantier « Avis », lot L8) : le balayage QUOTIDIEN des invitations
 * d'avis (`src/server/reviews/balayage-invitations.ts`), tâche répétable `avis-invitations` à 9 h,
 * heure de Paris. Les lots L12 y ajouteront la purge RGPD (tâche distincte, même file).
 *
 * Éteint par défaut : le balayage lit lui-même les interrupteurs `avis.demandes.*` ; interrupteurs
 * éteints ⇒ il ne fait RIEN. Table absente (worker plus récent que la migration) ⇒ journal
 * « en attente de migration », aucun envoi, aucune exception.
 *
 * `concurrency: 1` : deux passages simultanés se disputeraient les mêmes lignes (la « prise »
 * conditionnelle l'empêcherait d'envoyer deux fois, mais le passage travaillerait pour rien).
 *
 * Retour arrière du worker (M24) : éteindre d'abord les interrupteurs de demandes, retirer ensuite
 * les jobs `avis-*` de la file `emails` ; aucun e-mail n'est parti tant qu'ils sont éteints.
 *
 * Aucun nom, aucune adresse dans les journaux : des nombres.
 *
 * Marqueur de déploiement (`grep` dans le conteneur du worker) : `avis-worker`.
 */

import { Worker, type Job } from "bullmq";

import { AVIS_INVITATIONS_JOB_NAME, AVIS_QUEUE_NAME } from "@/lib/reviews/demandes-avis";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import type { AvisJobData } from "@/server/queue/types";

const NOM_SENTRY = "avis" as const;

export { AVIS_QUEUE_NAME, AVIS_INVITATIONS_JOB_NAME };

export type { AvisJobData };

async function processJob(job: Job<AvisJobData>): Promise<void> {
  // Import PARESSEUX : Prisma n'est chargé que dans le worker, au premier passage.
  const [{ prisma }, { passerBalayageInvitations }] = await Promise.all([
    import("@/lib/prisma"),
    import("@/server/reviews/balayage-invitations"),
  ]);
  // Les signaux de fin de prestation créent d'abord les demandes (lecture seule des prestations) ;
  // le balayage ci-dessous les envoie à J+3. Un échec ici ne doit pas empêcher les envois dus.
  try {
    const { balayerSignauxFinPrestation } = await import("@/server/reviews/signaux-fin-prestation");
    const s = await balayerSignauxFinPrestation();
    if (s.creees + s.refusees > 0) {
      console.warn(
        `[avis-worker] signaux de fin de prestation : ${s.creees} demande(s) créée(s), ${s.refusees} refusée(s)`,
      );
    }
  } catch (err) {
    console.error(
      "[avis-worker] signaux de fin de prestation :",
      err instanceof Error ? err.name : "inconnue",
    );
  }
  const b = await passerBalayageInvitations(
    prisma as unknown as Parameters<typeof passerBalayageInvitations>[0],
  );
  if (b.etat === "en_attente_migration") {
    console.warn(
      "[avis-worker] en attente de migration : table des invitations absente, aucun envoi",
    );
    return;
  }
  if (b.etat === "erreur") {
    // Échec franc : BullMQ journalise et le passage de demain reprendra l'état en base.
    throw new Error(`balayage des invitations en échec (job ${job.id ?? "?"})`);
  }
  const total =
    b.clientsEnvoyes + b.clientsRelances + b.collaborateursRattrapes + b.collaborateursRelances;
  if (total + b.ignorees + b.retenues + b.garees + b.echecs > 0) {
    console.warn(
      `[avis-worker] invitations : ${b.clientsEnvoyes} demande(s) client, ${b.clientsRelances} relance(s) client, ` +
        `${b.collaborateursRattrapes} rattrapage(s) collaborateur, ${b.collaborateursRelances} relance(s) collaborateur, ` +
        `${b.ignorees} ignorée(s), ${b.retenues} retenue(s), ${b.echecs} en échec` +
        (b.garees > 0 ? ` — ⚠ ${b.garees} GARDÉE(S) EN CORBEILLE (outbox-policy non posée)` : ""),
    );
  }
}

let workerInstance: Worker<AvisJobData> | null = null;

export function startAvisWorker(): Worker<AvisJobData> {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — avis-worker cannot start");

  workerInstance = new Worker<AvisJobData>(AVIS_QUEUE_NAME, processJob, {
    connection: { url: redisUrl },
    concurrency: 1,
    lockDuration: 120_000,
    removeOnComplete: { count: 50 },
    removeOnFail: { count: 100 },
  });

  workerInstance.on("failed", (job, err) => {
    console.error(`[avis-worker] job ${job?.id} failed:`, err);
    captureWorkerError(NOM_SENTRY, AVIS_QUEUE_NAME, job, err);
  });

  return workerInstance;
}
