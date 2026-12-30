/**
 * Réseau d'apporteurs — l'interrupteur du versement mensuel.
 * Ouvrira : un seul versement par mois, sur le site ET sur le worker. Branché : l'échéance figée d'une
 * facture retardée (`echeanceAFiger`, facturation.ts).
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_VERSEMENT_MENSUEL_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel.
 */
export function versementMensuelActif(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.APPORTEUR_VERSEMENT_MENSUEL_ENABLED === "true";
}
