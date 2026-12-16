import { DelayedError, type Job } from "bullmq";

/**
 * Constat 4 (audit CG 2026-12-16) — coupe-circuit actif : le job est REPORTÉ
 * (sans compter d'essai) au lieu de lever une erreur. Une erreur consommait les
 * 5 tentatives BullMQ (~7,5 min de backoff) : une pause plus longue perdait le job.
 * Même contrat que la fenêtre horaire de publication : `moveToDelayed` puis `DelayedError`.
 */
export const DELAI_PAUSE_COUPE_CIRCUIT_MS = 15 * 60_000;

export async function reporterPourCoupeCircuit(
  job: Pick<Job, "moveToDelayed" | "token">,
  maintenant: number = Date.now(),
): Promise<never> {
  await job.moveToDelayed(maintenant + DELAI_PAUSE_COUPE_CIRCUIT_MS, job.token);
  throw new DelayedError();
}
