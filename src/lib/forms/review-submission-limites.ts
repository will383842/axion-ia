// Limites de l'avis client : seules valeurs lues par le navigateur. Séparées du schéma pour ne
// pas lui livrer Zod. ⛔ Aucun import de `zod` ici.
export const REVIEW_COMMENT_MIN = 60;
export const REVIEW_COMMENT_MAX = 1500;
