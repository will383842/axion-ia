/** Statuts de job qu'« Approuver » refuse : partagés par l'action et par la liste « Points à vérifier ». */
import { MESSAGE_QUARANTAINE } from "./motifs-retenue";

/**
 * Statuts d'un job qui réécrit son texte (amélioration automatique, ou « Demander des
 * modifications »).
 */
export const STATUTS_JOB_EN_REECRITURE = [
  "queued",
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
  "quality_improving",
] as const;

/** Statuts qu'aucune approbation SANS dérogation ne franchit (rejoués dans la requête atomique). */
export const STATUTS_JOB_NON_APPROUVABLES = [
  ...STATUTS_JOB_EN_REECRITURE,
  "quarantined_critical",
] as const;

export const MESSAGE_REECRITURE_EN_COURS =
  "Ce texte est en cours de réécriture : attendez qu'il soit terminé, puis relisez-le.";

/** Refus dû à l'état du job (quarantaine hors « Publier quand même », ou réécriture), sinon `null`. */
export function refusStatutJob(
  statut: string | null | undefined,
  sousDerogation = false,
): string | null {
  if (statut === "quarantined_critical" && !sousDerogation) return MESSAGE_QUARANTAINE;
  return typeof statut === "string" &&
    (STATUTS_JOB_EN_REECRITURE as ReadonlyArray<string>).includes(statut)
    ? MESSAGE_REECRITURE_EN_COURS
    : null;
}
