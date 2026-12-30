/**
 * Content Generator — reports au lendemain bornés, étalés, et plafond du jour réservé (R6).
 *
 * Avant : le plafond du jour n'était que LU (cinq jobs en parallèle le dépassaient tous ensemble),
 * tout le stock reporté se réveillait à la même minute, et un job pouvait être reporté sans fin.
 *
 * Ici, sans migration ni nouvelle forme de tâche :
 *  - le nombre de reports vit dans `job.data.reports` (champ OPTIONNEL : absent = 0, un worker plus
 *    ancien l'ignore, les jobs déjà en file restent valides) ;
 *  - le réveil est étalé de 0 à 119 min après 7 h, de façon déterministe par job ;
 *  - la réservation du jour est un hash Redis par jour de Paris (un champ par job : ré-écrire le
 *    sien est idempotent), dont la somme (hors soi) s'ajoute à la dépense lue au registre.
 *
 * Budget jamais bloquant : un report pour le plafond du jour ou du mois n'est JAMAIS borné. Il se
 * compte à part (`job.data.reportsBudget`, optionnel) ; `reports` et sa borne restent pour le reste.
 *
 * Module sans accès direct à la base ni à Redis : les ports sont injectés (testable sans mock).
 */

/** Nombre maximal de reports au lendemain avant qu'un humain soit prévenu et le job arrêté. */
export const REPORTS_MAX_DEFAUT = 5;
/** Fenêtre d'étalement du réveil, en minutes après 7 h. */
export const ETALEMENT_MAX_MINUTES = 120;

export function reportsMax(env: Record<string, string | undefined> = process.env): number {
  const v = Number(env["CONTENT_GEN_REPORTS_MAX"]);
  return Number.isInteger(v) && v >= 1 && v <= 30 ? v : REPORTS_MAX_DEFAUT;
}

/** Début du `errorMessage` d'un job en attente parce qu'un budget est atteint. */
export const PREFIXE_REPORT_BUDGET = "report_plafond_";
/** Un report pour budget prévient à chaque multiple de ce nombre. */
export const ALERTE_TOUS_LES = 5;

/** Plafond du jour ou du mois : le job attend, sans limite de reports. */
export function estMotifBudget(motif: string): boolean {
  return motif === "plafond_jour" || motif === "plafond_mois";
}

/** Étalement déterministe (0 à 119 min) : un même job se réveille toujours au même créneau. */
export function etalementReveilMinutes(jobId: string): number {
  let h = 2166136261;
  for (let i = 0; i < jobId.length; i++) {
    h ^= jobId.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h % ETALEMENT_MAX_MINUTES;
}

/** Nombre de reports déjà subis, lu dans la charge du job (absent ou illisible = 0). */
export function reportsDejaFaits(data: unknown): number {
  return compteur((data as { reports?: unknown } | null | undefined)?.reports);
}

/** Nombre de reports pour budget déjà subis (absent ou illisible = 0). */
export function reportsBudgetDejaFaits(data: unknown): number {
  return compteur((data as { reportsBudget?: unknown } | null | undefined)?.reportsBudget);
}

function compteur(v: unknown): number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : 0;
}

export type DecisionReport =
  | { readonly reporter: true; readonly reports: number }
  | { readonly reporter: false; readonly reports: number };

/** Reporter encore, ou arrêter (maximum atteint). */
export function decisionReport(dejaFaits: number, max: number): DecisionReport {
  return dejaFaits >= max
    ? { reporter: false, reports: dejaFaits }
    : { reporter: true, reports: dejaFaits + 1 };
}

// ── Réservation du plafond du jour ────────────────────────────────────────────

export interface PortReservationJour {
  /** Pose (ou remplace) la réservation de ce job ; rend la somme des réservations des AUTRES, ou `null` si illisible. */
  readonly reserver: (jobId: string, montantUsd: number) => Promise<number | null>;
  readonly liberer: (jobId: string) => Promise<void>;
  readonly depenseDuJour: () => Promise<number>;
}

export type VerdictReservation =
  | { readonly reserve: true }
  | {
      readonly reserve: false;
      readonly motif: "plafond_atteint" | "registre_illisible";
      readonly message: string;
    };

/**
 * Réserve `montantUsd` sur le plafond du jour AVANT de payer. Ordre voulu : réservation d'abord, lecture
 * du registre ensuite (un job qui se termine entre les deux est compté deux fois, jamais zéro).
 * Refus : la réservation est relâchée. Redis illisible : on retombe sur la seule lecture du registre
 * (comportement d'avant), jamais un blocage de toute la production.
 */
export async function reserverPlafondJour(
  port: PortReservationJour,
  jobId: string,
  montantUsd: number,
  plafondUsd: number,
): Promise<VerdictReservation> {
  let autres: number | null = null;
  try {
    autres = await port.reserver(jobId, montantUsd);
  } catch {
    autres = null;
  }
  let depense: number;
  try {
    depense = await port.depenseDuJour();
  } catch {
    depense = Number.NaN;
  }
  if (!Number.isFinite(depense) || depense < 0) {
    await port.liberer(jobId).catch(() => undefined);
    return {
      reserve: false,
      motif: "registre_illisible",
      message:
        "Registre des coûts illisible — génération reportée au lendemain (aucun essai consommé)",
    };
  }
  const reserveAutres = autres ?? 0;
  const apres = autres === null ? depense : depense + reserveAutres + montantUsd;
  if (apres > plafondUsd || (autres === null && depense >= plafondUsd)) {
    await port.liberer(jobId).catch(() => undefined);
    return {
      reserve: false,
      motif: "plafond_atteint",
      message: `Plafond du jour atteint : ${depense.toFixed(2)} $ dépensés, ${reserveAutres.toFixed(2)} $ réservés par d'autres jobs (plafond ${plafondUsd.toFixed(2)} $) — génération reportée au lendemain (aucun essai consommé)`,
    };
  }
  return { reserve: true };
}
