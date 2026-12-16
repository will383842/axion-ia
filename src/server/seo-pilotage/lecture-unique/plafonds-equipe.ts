/**
 * Plafonds de dépense de l'équipe SEO (lot C8a du plan J), pour l'AFFICHAGE de la console seulement.
 * Les plafonds réellement appliqués sont les secrets de dépôt SEO_EQUIPE_PLAFOND_PASSAGE_USD et
 * SEO_EQUIPE_PLAFOND_MENSUEL_USD lus par `.github/workflows/seo-equipe-api.yml` : ces constantes
 * peuvent donc différer du secret (le dépôt est public, le montant réel n'y figure pas).
 * Le cumul du mois consommé n'est PAS lu ici (tenu côté serveur par le verrou, lot L6) :
 * l'affichage le relit dans `depenses.ts`, sinon « indisponible », jamais zéro.
 * Jour et semaine : décision L-1 du plan L ; ils entrent au workflow avec L7.
 */
export const PLAFOND_PASSAGE_EQUIPE_USD = 30;
export const PLAFOND_MENSUEL_EQUIPE_USD = 80;
export const PLAFOND_JOUR_EQUIPE_USD = 30;
export const PLAFOND_SEMAINE_EQUIPE_USD = 35;
