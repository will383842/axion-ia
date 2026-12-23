/**
 * Délai maximal d'un job de génération (worker content-gen).
 *
 * Avant ce module, rien ne bornait la durée d'un job : un appel fournisseur qui
 * ne répond jamais gardait le job en `running` indéfiniment (et son slot de
 * campagne consommé).
 *
 * Contrat :
 *  - valeur par défaut prudente : 20 min (une génération normale prend 1 à
 *    5 min, la boucle qualité/équipe éditoriale un peu plus) ;
 *  - configurable par `CONTENT_GEN_JOB_TIMEOUT_MS` (bornée 1 min – 2 h ; une
 *    valeur illisible ou hors bornes retombe sur le défaut, jamais sur « 0 »
 *    qui tuerait tous les jobs) ;
 *  - au dépassement : le job passe `failed` avec un message clair, l'erreur
 *    levée est `UnrecoverableError` (BullMQ ne rejoue PAS : chaque essai
 *    serait facturé) et un `AbortSignal` est déclenché ;
 *  - le travail abandonné ne peut plus rien écrire d'important :
 *    `leverSiDelaiDepasse(jobId)` est appelé aux points de non-retour du
 *    worker (avant l'écriture du résultat) et lève si le délai est dépassé.
 *    Il n'écrit plus aucun statut ; un appel déjà parti au
 *    fournisseur peut toutefois se terminer et être facturé.
 *
 * Aucun changement de forme des jobs BullMQ : ce module ne touche pas aux
 * payloads, il enveloppe seulement l'exécution (compatible app/worker dans
 * les deux sens, cf. AGENTS.md).
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { UnrecoverableError } from "bullmq";

export const DELAI_JOB_DEFAUT_MS = 20 * 60_000;
const DELAI_JOB_MIN_MS = 60_000;
const DELAI_JOB_MAX_MS = 2 * 60 * 60_000;

export function delaiJobMs(
  env: Readonly<Record<string, string | undefined>> = process.env,
): number {
  const brut = env["CONTENT_GEN_JOB_TIMEOUT_MS"];
  if (brut === undefined || brut.trim() === "") return DELAI_JOB_DEFAUT_MS;
  const n = Number(brut);
  if (!Number.isFinite(n) || n < DELAI_JOB_MIN_MS) return DELAI_JOB_DEFAUT_MS;
  return Math.min(Math.floor(n), DELAI_JOB_MAX_MS);
}

export class DelaiJobDepasseError extends UnrecoverableError {
  constructor(delaiMs: number) {
    super(
      `Génération interrompue : délai maximal de ${Math.round(delaiMs / 60_000)} min dépassé ` +
        `(variable CONTENT_GEN_JOB_TIMEOUT_MS). Le job n'est pas rejoué automatiquement : ` +
        `relancez-le depuis la console si besoin.`,
    );
    this.name = "DelaiJobDepasseError";
  }
}

/**
 * Contexte du job, porté par la chaîne asynchrone de son travail : aucune table
 * partagée à tenir à jour ni à vider.
 */
const contexte = new AsyncLocalStorage<{
  jobId: string;
  controller: AbortController;
  delaiMs: number;
}>();

function contexteDuJob(jobId: string) {
  const e = contexte.getStore();
  return e?.jobId === jobId ? e : undefined;
}

/** Signal d'annulation du job en cours (undefined hors délai géré). */
export function signalDuJob(jobId: string): AbortSignal | undefined {
  return contexteDuJob(jobId)?.controller.signal;
}

/** Message d'échec à enregistrer si le délai du job est dépassé, sinon null. */
export function messageDelaiDepasse(jobId: string): string | null {
  const e = contexteDuJob(jobId);
  return e?.controller.signal.aborted ? new DelaiJobDepasseError(e.delaiMs).message : null;
}

/** À appeler avant toute écriture irréversible : lève si le délai est dépassé. */
export function leverSiDelaiDepasse(jobId: string): void {
  const e = contexteDuJob(jobId);
  if (e?.controller.signal.aborted) throw new DelaiJobDepasseError(e.delaiMs);
}

export async function executerAvecDelai<T>(
  jobId: string,
  delaiMs: number,
  travail: (signal: AbortSignal) => Promise<T>,
  onDelai: () => Promise<void>,
): Promise<T> {
  const controller = new AbortController();
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  // Si le travail abandonné échoue plus tard, Promise.race l'a déjà pris en charge.
  const travailEnCours = contexte.run({ jobId, controller, delaiMs }, () =>
    travail(controller.signal),
  );
  const depasse = new Promise<never>((_, rejeter) => {
    minuteur = setTimeout(() => {
      controller.abort();
      void onDelai()
        .catch(() => undefined)
        .then(() => rejeter(new DelaiJobDepasseError(delaiMs)));
    }, delaiMs);
  });
  try {
    return await Promise.race([travailEnCours, depasse]);
  } finally {
    clearTimeout(minuteur);
  }
}
