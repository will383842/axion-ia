/**
 * Espace client (ADR 0086, Q1) : les stagiaires sont informés AVANT que leur employeur voie une pièce à leur
 * nom. `null` : ils ne le sont pas encore. Aucune pièce nominative d'une session ne sort, ni en liste, ni au
 * téléchargement.
 *
 * Comment la poser : le jour de MISE EN LIGNE des textes d'information, jamais avant, sous la forme
 * `new Date("AAAA-MM-JJ")`. Textes mis en ligne en cours de journée : écrire le lendemain. Le même jour
 * s'inscrit d'abord dans l'ADR 0086, ligne « Stagiaires informés le » (garde). Seules les sessions qui
 * COMMENCENT ce jour-là ou après (jour de Paris) montrent alors leurs pièces ; les autres, jamais.
 *
 * Seule dans son module : les tests la remplacent. La règle est dans `perimetre-espace-client.ts`.
 */
export const INFORMATION_STAGIAIRES_DEPUIS: Date | null = new Date("2026-12-29");
