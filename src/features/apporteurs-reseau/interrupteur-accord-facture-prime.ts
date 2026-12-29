/**
 * Réseau d'apporteurs — l'interrupteur de l'accord « Axion-IA.com fait la facture de ma prime ».
 * Ouvre : la carte de l'espace, son action, la saisie en console d'un accord reçu par courriel.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED` vaut exactement "true",
 * sur le site ET le worker. Lu à CHAQUE appel. ÉTEINT APRÈS USAGE : plus aucun nouvel accord, mais ceux
 * déjà donnés restent lus (sinon une prime promise se bloquerait et un avoir porterait une fausse mention).
 */
export function accordFacturePrimeActif(): boolean {
  return process.env.APPORTEUR_PRIMES_ACCORD_FACTURE_ENABLED === "true";
}
