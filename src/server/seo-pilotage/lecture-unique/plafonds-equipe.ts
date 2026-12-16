/**
 * Plafonds de dépense de l'équipe SEO (lot C8a du plan J), pour l'AFFICHAGE de la console seulement.
 * Les plafonds réellement appliqués sont les secrets de dépôt SEO_EQUIPE_PLAFOND_PASSAGE_USD et
 * SEO_EQUIPE_PLAFOND_MENSUEL_USD lus par `.github/workflows/seo-equipe-api.yml` : ces constantes
 * peuvent donc différer du secret (le dépôt est public, le montant réel n'y figure pas).
 * Le cumul du mois consommé n'est PAS lu ici (tenu côté serveur par le verrou : lot L2) →
 * « indisponible », jamais zéro.
 */
export const PLAFOND_PASSAGE_EQUIPE_USD = 30;
export const PLAFOND_MENSUEL_EQUIPE_USD = 80;
