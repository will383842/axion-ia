/**
 * Masque UNIQUE des coordonnées du client d'une demande : l'espace de la personne et l'export (art. 15) l'appellent tous les
 * deux, pour qu'aucun des deux ne dérive. Module pur, sans base ni horloge.
 *
 *  · régime vide (ligne ancienne) : jamais masqué, parcours habituel ;
 *  · `garde_v3` : masqué tant que l'issue n'est pas `acceptee` ;
 *  · `appel_v4` : masqué tant que l'appel n'est pas prouvé pris (`appelPrisAt` posé) ou si l'équipe a repris la demande ;
 *  · tout AUTRE régime (inconnu de cette version) : TOUJOURS masqué. Une version plus ancienne ne sait pas ce qu'une valeur
 *    nouvelle autorise : elle ne montre rien.
 * Valeurs recopiées (pas d'import du dépôt de la garde) : cf. `garde-repository.ts`.
 */
export const REGIME_OFFRE_LECTURE = "garde_v3";
export const REGIME_APPEL_LECTURE = "appel_v4";
export const ISSUE_OFFRE_ACCEPTEE_LECTURE = "acceptee";

export interface PreuveAppel {
  appelPrisAt?: Date | null;
  repriseAt?: Date | null;
}

export function coordonneesMasquees(
  regime: string | null | undefined,
  issue: string | null | undefined,
  appel: PreuveAppel = {},
): boolean {
  if (regime === null || regime === undefined || regime === "") return false;
  if (regime === REGIME_OFFRE_LECTURE) return issue !== ISSUE_OFFRE_ACCEPTEE_LECTURE;
  if (regime === REGIME_APPEL_LECTURE) return !(appel.appelPrisAt && !appel.repriseAt);
  return true;
}
