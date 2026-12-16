/**
 * Adaptateur Axion-IA.com (P-produit-4) : seul point par lequel le pilotage SEO importe le site.
 * Un fichier par module source : le chargement reste exactement celui d'avant (aucun import en plus).
 */
// `export *` ne relaie pas l'export par défaut : il est nommé ici. Seule lecture de `app/` par le
// moteur (le contrôle de robots.txt compare la prod au fichier servi), déjà faite avant P-produit-4.
// eslint-disable-next-line no-restricted-imports -- relais serveur, aucun code client
export { default } from "@/app/robots";
