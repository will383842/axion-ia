/**
 * Signal de délai de l'exécution en cours, porté par sa chaîne asynchrone : une ancienne exécution
 * garde le sien même quand la relance du même job tourne à côté.
 *
 * Module pur (ni file, ni base) : lu par le routeur de fournisseurs, que les pages partagent.
 */
import { AsyncLocalStorage } from "node:async_hooks";

export class JobAnnuleError extends Error {
  constructor(jobId: string) {
    super(`Job ${jobId} annulé ou relancé : cette exécution s'arrête.`);
    this.name = "JobAnnuleError";
  }
}

export const contexteJob = new AsyncLocalStorage<{
  jobId: string;
  controller: AbortController;
  delaiMs: number;
}>();

export function contexteDuJob(jobId: string) {
  const e = contexteJob.getStore();
  return e?.jobId === jobId ? e : undefined;
}

/** Signal d'annulation du job en cours (undefined hors délai géré). */
export function signalDuJob(jobId: string): AbortSignal | undefined {
  return contexteDuJob(jobId)?.controller.signal;
}

/** Avant un appel payant : lève si l'exécution en cours a dépassé son délai. */
export function leverSiExecutionAbandonnee(): void {
  const e = contexteJob.getStore();
  if (e?.controller.signal.aborted) throw new JobAnnuleError(e.jobId);
}
