/**
 * Masque UNIQUE des coordonnées du client d'une demande : l'espace de la personne et l'export (art. 15) l'appellent tous les
 * deux, pour qu'aucun des deux ne dérive. Module pur, sans base ni horloge : l'heure de lecture est un paramètre obligatoire, jamais lue ici.
 *
 *  · TOUT régime : masqué dès que `repriseAt` est posé (Axion-IA.com a repris la main) ou que la demande est `terminee` ;
 *    les coordonnées ne sont alors que MASQUÉES à l'affichage, jamais effacées en base ;
 *  · régime vide (ligne ancienne) : visible tant que la demande n'est pas reprise ni terminée ;
 *  · `garde_v3` : masqué tant que l'issue n'est pas `acceptee` ;
 *  · `appel_v4` : visible SEULEMENT si `appelPrisAt` est posé, `repriseAt` vide, ET (`appelContactId` posé OU `maintenant`
 *    strictement avant `appelJusquAt`). Exactement à l'heure = échu ; heure limite absente sans contact = masqué ;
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
  appelJusquAt?: Date | null;
  appelContactId?: string | null;
  /** La demande est terminée (fin du suivi) : masque aussi, quel que soit le régime. */
  terminee?: boolean;
}

export function coordonneesMasquees(
  regime: string | null | undefined,
  issue: string | null | undefined,
  appel: PreuveAppel,
  maintenant: Date,
): boolean {
  if (appel.repriseAt || appel.terminee === true) return true;
  if (regime === null || regime === undefined || regime === "") return false;
  if (regime === REGIME_OFFRE_LECTURE) return issue !== ISSUE_OFFRE_ACCEPTEE_LECTURE;
  if (regime === REGIME_APPEL_LECTURE) {
    if (!appel.appelPrisAt || appel.repriseAt) return true;
    if (appel.appelContactId) return false;
    return !(appel.appelJusquAt && maintenant.getTime() < appel.appelJusquAt.getTime());
  }
  return true;
}
