/**
 * Plafonds de dépense de l'équipe SEO (lot C8a du plan J). Valeurs miroir des secrets de dépôt
 * SEO_EQUIPE_PLAFOND_PASSAGE_USD et SEO_EQUIPE_PLAFOND_MENSUEL_USD lus par
 * `.github/workflows/seo-equipe-api.yml` (P-autonomie-3) : à tenir à la main, aucun test ne peut lire
 * la valeur d'un secret. Le cumul du mois consommé n'est PAS lu ici
 * (il est tenu côté serveur par le verrou : lot L2) → « indisponible », jamais zéro.
 */
export const PLAFOND_PASSAGE_EQUIPE_USD = 30;
export const PLAFOND_MENSUEL_EQUIPE_USD = 80;
