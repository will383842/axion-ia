/**
 * Signal de délai de l'exécution en cours, porté par sa chaîne asynchrone : une ancienne exécution
 * garde le sien même quand la relance du même job tourne à côté.
 *
 * Module pur (ni file, ni base) : lu par le routeur de fournisseurs, que les pages partagent.
 */
import { AsyncLocalStorage } from "node:async_hooks";

export class JobAnnuleError extends Error {
  /** Vrai seulement si l'arrêt est survenu avant tout envoi : rien à compter. */
  rienEnvoye?: boolean;

  constructor(jobId: string) {
    super(`Job ${jobId} annulé ou relancé : cette exécution s'arrête.`);
    this.name = "JobAnnuleError";
  }
}

export const contexteJob = new AsyncLocalStorage<{
  jobId: string;
  controller: AbortController;
  delaiMs: number;
  /** Jeton (`startedAt`) de cette exécution, posé quand le worker a lu le job. */
  jeton?: Date | null;
}>();

export function contexteDuJob(jobId: string) {
  const e = contexteJob.getStore();
  return e?.jobId === jobId ? e : undefined;
}

/** Retient le jeton de l'exécution en cours, lu par les points de reprise. */
export function noterJetonExecution(jobId: string, jeton: Date | null): void {
  const e = contexteDuJob(jobId);
  if (e) e.jeton = jeton;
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

/** Vrai si l'exécution en cours a dépassé son délai. */
export function executionAbandonnee(): boolean {
  return contexteJob.getStore()?.controller.signal.aborted === true;
}

/** Ce que le `fetch` gardé a fait pour UN appel : un envoi réel, ou un envoi refusé. */
export interface SuiviEnvois {
  parti: boolean;
  refus?: JobAnnuleError;
}

/**
 * `fetch` donné aux SDK : aucun envoi après le délai maximal, réessais internes compris. Lever ici
 * serait lu comme une panne réseau (réessayée, puis emballée) : on rend une réponse factice que le
 * SDK ne réessaie pas (`x-should-retry`), et l'appelant relance `suivi.refus` tel quel.
 */
export function fetchSaufArret(suivi: SuiviEnvois): typeof globalThis.fetch {
  return async (url, init) => {
    try {
      leverSiExecutionAbandonnee();
    } catch (err) {
      suivi.refus = err as JobAnnuleError;
      return new Response(null, { status: 400, headers: { "x-should-retry": "false" } });
    }
    suivi.parti = true;
    return globalThis.fetch(url, init);
  };
}
