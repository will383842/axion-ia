/**
 * Promesses interdites dans les textes publics de la galerie (règles de fer de Will) :
 * pas de prix ni de montant d'offre, pas de « garanti », pas de superlatif,
 * pas de nombre de consultants (Axion-IA est une start-up avec des collaborateurs).
 */

/** Montant en euros : « 490 € », « 1 490 € », « dès 490 euros », « 8 400 €/an ». */
const MONTANT_EUROS = String.raw`\d(?:[\d\s\u00a0\u202f.,]*\d)?\s*(?:€|\beuros?\b|\bEUR\b)`;

const NOMBRES_EN_LETTRES = String.raw`(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|quinze|vingt|trente|quarante|cinquante|cent)`;

/** Garanti, superlatif, nombre de consultants. Aucune exception, quel que soit le champ. */
const AUTRES_PROMESSES = [
  String.raw`\bgaranti(?:e|s|es)?\b`,
  String.raw`\bguaranteed\b`,
  String.raw`\bmeilleur(?:e|s|es)?\b`,
  String.raw`\bthe best\b`,
  String.raw`\b(?:\d+|${NOMBRES_EN_LETTRES})\s+consultant(?:e)?s?\b`,
].join("|");

/**
 * Contrôle strict (alt, caption, metaTitle, metaDescription, aiSummary, embedTitle…) :
 * refuse aussi tout montant en euros.
 */
export const FORBIDDEN_CLAIMS = new RegExp(`${MONTANT_EUROS}|${AUTRES_PROMESSES}`, "i");

/**
 * Contrôle de la description : les chiffres d'un cas client (« évite 8 400 €/an »,
 * « de 300 € à 50 € par semaine ») sont tolérés, le reste reste interdit.
 */
export const FORBIDDEN_CLAIMS_SANS_PRIX = new RegExp(AUTRES_PROMESSES, "i");

/** Choisit la regex selon le champ : seule « description » tolère les montants. */
export function forbiddenClaimsFor(champ: string): RegExp {
  return champ === "description" ? FORBIDDEN_CLAIMS_SANS_PRIX : FORBIDDEN_CLAIMS;
}
