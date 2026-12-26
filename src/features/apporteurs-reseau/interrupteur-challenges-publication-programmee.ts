/**
 * Réseau d'apporteurs — l'interrupteur de la publication programmée des challenges (lot 5-D3).
 * Ouvre : la programmation en console (site) ET l'étape « publication-programmee » du passage (worker).
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_CHALLENGES_PUBLICATION_PROGRAMMEE_ENABLED` vaut
 * exactement "true". Lu à CHAQUE appel. Allumé, rien ne se publie sans accord nommé enregistré
 * (challenge, règlement, date).
 */
export function publicationProgrammeeActive(): boolean {
  return process.env.APPORTEUR_CHALLENGES_PUBLICATION_PROGRAMMEE_ENABLED === "true";
}
