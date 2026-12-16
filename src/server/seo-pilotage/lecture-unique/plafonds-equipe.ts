/**
 * Plafonds de dépense de l'équipe SEO (lot C8a du plan J). Valeurs miroir de
 * `.github/workflows/seo-equipe-api.yml` (PLAFOND_PASSAGE_USD, PLAFOND_MENSUEL_USD) : le test
 * `plafonds-equipe.spec.ts` échoue si elles divergent. Le cumul du mois consommé n'est PAS lu ici
 * (il est tenu côté serveur par le verrou : lot L2) → « indisponible », jamais zéro.
 */
export const PLAFOND_PASSAGE_EQUIPE_USD = 30;
export const PLAFOND_MENSUEL_EQUIPE_USD = 80;
