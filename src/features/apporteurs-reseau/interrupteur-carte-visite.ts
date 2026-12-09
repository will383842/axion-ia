/**
 * Réseau d'apporteurs — l'interrupteur des cartes de visite.
 * Ouvre : l'onglet « Supports » de l'espace et le téléchargement des trois PDF de la carte.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_CARTE_VISITE_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel, jamais figé à l'import. Côté SERVEUR seulement (la variable n'est pas
 * `NEXT_PUBLIC_`), côté app seulement (le worker ne la lit pas).
 *
 * Il ne gouverne PAS le lien du QR (`/c/<code>`) : une carte déjà imprimée doit toujours mener quelque part.
 */
export function carteVisiteActive(): boolean {
  return process.env.APPORTEUR_CARTE_VISITE_ENABLED === "true";
}
