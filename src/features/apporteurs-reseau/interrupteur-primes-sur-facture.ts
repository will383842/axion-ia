/**
 * Réseau d'apporteurs — l'interrupteur des primes payées sur la facture REÇUE de la personne (lot 4-F1).
 * Ouvre : le bloc de la console « Commissions », ses actions, l'ouverture du fichier et les alertes du passage
 * quotidien. Il ne ferme PAS la lecture ni le virement d'une facture déjà acceptée.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_PRIMES_SUR_FACTURE_ENABLED` vaut exactement "true", sur le
 * site ET le worker. Lu à CHAQUE appel.
 */
export function primesSurFactureActives(): boolean {
  return process.env.APPORTEUR_PRIMES_SUR_FACTURE_ENABLED === "true";
}
