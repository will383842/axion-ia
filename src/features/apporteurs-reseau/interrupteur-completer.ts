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

/**
 * L'ENVOI au CRM des compléments validés (`server/crm-sync/reseau-complement.ts`), réglage séparé.
 * ABSENT = ÉTEINT. Lu à travers `isCrmSyncReseauComplementsEnabled` (envoi et phrase de la console).
 */
export function envoiCompleterActif(): boolean {
  return process.env.APPORTEUR_COMPLETER_ENVOI_ENABLED === "true";
}
