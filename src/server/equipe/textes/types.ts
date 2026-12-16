/**
 * Types des textes d'une page de collaborateur (table `team_member_textes`).
 * Ce module n'importe rien du code d'amélioration des textes ; seul celui-ci importe ce module, jamais l'inverse.
 */

/**
 * `origine` = réponse envoyée ; `personne` = correction du collaborateur dans l'aperçu ;
 * `amelioree` = mise en forme automatique ; `will` = modification en console.
 */
export type VersionTexte = "origine" | "personne" | "amelioree" | "will";

export type StatutTexte = "en_vigueur" | "proposition" | "ecartee";

/** Identifiant de question de `SECTIONS_PAGE` (`intitule`, `presentation`, `etape_2_texte`, `chemin_ia`…). */
export type IdQuestion = string;

export const VERSIONS_TEXTE: readonly VersionTexte[] = ["origine", "personne", "amelioree", "will"];
export const STATUTS_TEXTE: readonly StatutTexte[] = ["en_vigueur", "proposition", "ecartee"];
