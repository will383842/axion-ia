/**
 * Réseau d'apporteurs — l'interrupteur des récompenses en nature des challenges (lot 5-G1).
 * Ouvre : le choix d'un lot à la place du virement d'une prime, sa commande et sa remise.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si le circuit de paiement connaît les lots ET si
 * `APPORTEUR_CHALLENGES_NATURE_ENABLED` vaut exactement "true". Lu à CHAQUE appel. Aujourd'hui le
 * virement verserait la prime ENTIÈRE en plus du lot : allumer le réglage ne suffit pas.
 *
 * L'export et l'effacement d'un lot déjà enregistré ne dépendent PAS de cet interrupteur.
 */
/** Passe à vrai dans le lot qui apprend au virement à déduire la part HT d'un lot. */
export const CIRCUIT_DE_PAIEMENT_DES_LOTS_PRET: boolean = false;

export const challengesNatureActifs = (): boolean =>
  CIRCUIT_DE_PAIEMENT_DES_LOTS_PRET && process.env.APPORTEUR_CHALLENGES_NATURE_ENABLED === "true";
