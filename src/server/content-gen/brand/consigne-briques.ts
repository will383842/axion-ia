/**
 * Consignes des « briques » exigées par la porte de complétude (`quality/data-quality-gate.ts`) :
 * les minimums sont écrits noir sur blanc dans les prompts, au même endroit pour tous les
 * générateurs. Sans eux le modèle rendait « 1-2 phrases », soit souvent moins de 15 mots.
 *
 * L'avis est TOUJOURS celui d'Axion-IA.com (voix collective) : un texte écrit par un modèle ne se
 * met jamais dans la bouche d'une personne (voir `SIGNATURE_AVIS`, `expert-bank.ts`). Module PUR.
 */

export const CONSIGNE_POINT_CLE =
  '"keyTakeaway" : OBLIGATOIRE, 1 à 2 phrases de 12 à 35 mots = LE point clé à retenir (synthèse autonome, citable telle quelle).';

export const CONSIGNE_AVIS =
  '"expertTake" : OBLIGATOIRE, 1 à 2 phrases de 20 à 45 mots (jamais moins de 15) = point de vue d\'Axion-IA.com, voix collective (jamais une personne nommée, ni « je », ni témoignage) : une position concrète et utile, sans chiffre ni statistique.';

export const CONSIGNE_FAQ_VALIDE =
  "Chaque question de FAQ est une phrase entière d'au moins 20 caractères qui finit par « ? » ; chaque réponse fait au moins 60 caractères et n'est jamais répétée d'une question à l'autre.";
