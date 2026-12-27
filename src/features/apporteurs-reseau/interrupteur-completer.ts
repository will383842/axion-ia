/**
 * Réseau d'apporteurs — l'interrupteur de « Compléter une entreprise ».
 * Ouvre : la proposition d'un complément et sa validation en console.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_COMPLETER_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel, côté serveur seulement.
 */
export function completerActif(): boolean {
  return process.env.APPORTEUR_COMPLETER_ENABLED === "true";
}
