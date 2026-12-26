/**
 * Consignes GEO du générateur principal `blog_article` (issue #4477, fiches C55, C56, C57,
 * C59, C61, C65) : ce qu'un moteur d'IA peut citer. Écrites dans le vocabulaire du Guide de
 * conviction v2 (`guide-conviction.ts`), sans prix, sans promesse, sans délai d'Axion-IA.com.
 *
 * Les autres générateurs reçoivent les mêmes règles par `kb/chiffres-verifies.ts` (#4495) :
 * une fois les deux PR fusionnées, garder une seule des deux sources.
 *
 * Module PUR.
 */

export const GEO_FAQ_MIN = 5;
export const GEO_FAQ_MAX = 8;

/** Intertitres du plan. La FAQ du champ "faq" est affichée par la page : pas de doublon dans le corps. */
export const GEO_H2 =
  'question complète telle qu\'un dirigeant la tape, terminée par ? ; au moins 60 % des h2 en question ; jamais de section « Questions fréquentes » : la FAQ est rendue à part, depuis "faq"';

/** FAQ : aucune vraie requête n'est fournie au modèle, la consigne ne prétend donc pas le contraire. */
export const GEO_FAQ = `"faq" : ${GEO_FAQ_MIN} à ${GEO_FAQ_MAX} questions qu'un dirigeant pose sur ce sujet, en phrase entière, sujet nommé (jamais « ça » ni « il »), dont 2 variantes longues qui précisent le métier ou le type d'organisation. Chaque réponse fait 40 à 60 mots et sa première phrase répond seule.`;

/** Ordre des sections : la question du lecteur d'abord, Axion-IA.com une seule fois, à la fin. */
export const GEO_PLAN =
  "dans cet ordre : la réponse à la question du lecteur → les critères pour choisir ou juger → les étapes à suivre → les erreurs à éviter → ce qui fait varier le coût (aucun montant en euros) et les délais (source publique nommée avec son année, sinon qualitatif) → UNE seule section « comment Axion-IA.com s'y prend » (méthode et livrables, sans promesse). Pas de section de preuves ni de résultats sans faits fournis.";

/** Phrases de définition citables hors contexte. */
export const GEO_DEFINITIONS =
  "DÉFINITIONS : à sa première apparition, chaque terme clé du sujet est défini en une phrase autonome de la forme « X est… » ou « X désigne… », de 15 à 30 mots, le terme en sujet et encadré avec <dfn>. Une définition ouvre une explication utile : jamais une section entière.";

/** Chiffres et faits datés, avec leur source. */
export const GEO_CHIFFRES =
  "Un chiffre = valeur + année + source nommée + lien, dans la même phrase ; s'il manque l'année ou la source, n'écris pas le chiffre. Une loi, une aide ou une obligation est citée avec son nom complet et sa date, seulement si les faits fournis les donnent. Ne devine jamais une date.";

/**
 * Délais : ceux d'une source publique, jamais un engagement. La voix de marque commune
 * (`brand-voice.ts`) garde « 0 délai chiffré » en fin de prompt : on dit ici ce qu'il vise.
 */
export const GEO_DELAIS =
  "aucun délai promis par Axion-IA.com (« 0 délai chiffré » vise nos délais ; un délai venant d'une source publique est permis, avec sa source et son année)";

export const GEO_PARAGRAPHES =
  "paragraphes de 2 à 4 phrases, 70 mots au plus, une idée par paragraphe";

/** Défauts du nombre de questions (liste vide = conforme). Forme : corrigée ou notée, jamais bloquante. */
export function defautsFaqGeo(faq: unknown): string[] {
  const n = Array.isArray(faq) ? faq.length : 0;
  return n >= GEO_FAQ_MIN && n <= GEO_FAQ_MAX
    ? []
    : [`la FAQ compte ${n} question(s) : il en faut de ${GEO_FAQ_MIN} à ${GEO_FAQ_MAX}`];
}

/** Garde les 8 premières questions ; en dessous de 5, rien n'est inventé. */
export function borneFaqGeo<T>(faq: ReadonlyArray<T> | undefined): ReadonlyArray<T> {
  // Le JSON du modèle n'est pas typé : une FAQ qui n'est pas une liste vaut « aucune ».
  return Array.isArray(faq) ? faq.slice(0, GEO_FAQ_MAX) : [];
}
