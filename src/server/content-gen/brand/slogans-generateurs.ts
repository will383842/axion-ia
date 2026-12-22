/**
 * Les deux seuls slogans permis dans les prompts des générateurs (décision de Will, 22/12/2026).
 * Aucun autre slogan ne s'écrit ici ni dans un prompt. Texte seul, aucune dépendance.
 */

/** Slogan COURT : ligne d'identité d'un prompt, là où la place manque. */
export const SLOGAN_COURT = "Nous transformons votre entreprise. L'IA est le moyen.";

/** Slogan LONG : présentation plus complète ; il finit par le slogan court. */
export const SLOGAN_LONG = `Des résultats dans vos comptes, pas des promesses d'IA. ${SLOGAN_COURT}`;

/**
 * Positionnement donné au modèle. Le bloc de positionnement interdit de réciter un slogan dans le
 * texte publié : la consigne le rappelle ici pour que les deux ne se contredisent pas.
 */
export const POSITION_COURTE = `Positionnement d'Axion-IA.com (à faire sentir, jamais à réciter) : « ${SLOGAN_COURT} »`;
export const POSITION_LONGUE = `Positionnement d'Axion-IA.com (à faire sentir, jamais à réciter) : « ${SLOGAN_LONG} »`;
