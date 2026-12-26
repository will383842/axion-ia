/**
 * Réseau d'apporteurs — l'interrupteur des récompenses en nature des challenges (lot 5-G1).
 * Ouvre : le choix d'un lot à la place du virement d'une prime, sa commande et sa remise.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_CHALLENGES_NATURE_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel. ⛔ Avant d'allumer : le circuit de paiement doit savoir ne virer QUE la TVA d'une
 * commission réglée en lot ; il ne le sait pas encore.
 *
 * L'export et l'effacement d'un lot déjà enregistré ne dépendent PAS de cet interrupteur.
 */
export function challengesNatureActifs(): boolean {
  return process.env.APPORTEUR_CHALLENGES_NATURE_ENABLED === "true";
}
