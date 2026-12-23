/**
 * Les six contrôles de la porte JAMAIS ÉCRITS, tolérés tant qu'ils n'existent pas.
 *
 * Décision explicite de Will (2026-12-05, 22 h) : leur « non évalué, pas encore branché » est
 * consigné dans le verdict mais ne bloque plus, et les articles sont validés et publiés
 * automatiquement. Liste EXPLICITE et FERMÉE : on n'y ajoute rien sans une nouvelle décision.
 *
 *  - ne tolère que l'ABSENCE au registre. Un de ces contrôles qui devient écrit est évalué comme
 *    n'importe quel autre : « non évalué » ou « échec » bloque de nouveau, de lui-même ;
 *  - ne tolère aucun autre « non évalué » (source indisponible d'un critère écrit, ex. B06 ;
 *    erreur d'un critère ; réglages illisibles).
 *
 * Module PUR, sans import : partagé par la porte et par le contrat de la chaîne.
 */
export const IDS_NON_BRANCHES_TOLERES: ReadonlyArray<string> = Object.freeze([
  "B02",
  "B04",
  "B09",
  "B10",
  "B12",
  "B16",
]);

export const RAISON_NON_BRANCHE =
  "Non évalué, pas encore branché : ne bloque pas (décision du 2026-12-05).";

export function estNonBrancheTolere(id: string): boolean {
  return IDS_NON_BRANCHES_TOLERES.includes(id);
}
