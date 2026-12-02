/**
 * Promesses interdites dans les textes publics de la galerie (règles de fer de Will) :
 * pas de prix ni de montant d'offre, pas de « garanti », pas de superlatif,
 * pas de nombre de consultants (Axion-IA est une start-up avec des collaborateurs),
 * pas de frais de déplacement.
 */

/**
 * Montant en euros : « 490 € », « 1 490 € », « dès 490 euros », « 8 400 €/an »,
 * « €490 », « € 490 », « €8,400/year », « 8 k€ », « 8k€ ».
 */
const MONTANT_EUROS = [
  String.raw`\d(?:[\d\s  .,]*\d)?\s*(?:€|\beuros?\b|\bEUR\b)`,
  String.raw`€\s*\d`,
  String.raw`\d\s*k\s*€`,
].join("|");

const NOMBRES_EN_LETTRES = String.raw`(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|cent|two|three|four|five|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)`;

const EFFECTIF = String.raw`(?:consultant|expert|collaborat(?:eur|rice)|collaborator)(?:e)?s?`;

/** Garanti, superlatif, nombre de consultants, frais de déplacement. Aucune exception, quel que soit le champ. */
const AUTRES_PROMESSES = [
  String.raw`\bgarant(?:i|ir|issons|it)\w*`,
  String.raw`\bguarantee[sd]?\b`,
  String.raw`\bmeilleur(?:e|s|es)?\b`,
  String.raw`\bbest\b`,
  String.raw`\b(?:\d+|${NOMBRES_EN_LETTRES})\s+${EFFECTIF}\b`,
  String.raw`\bfrais\s+de\s+d[ée]placement\b`,
  String.raw`\btravel\s+fees?\b`,
].join("|");

/**
 * Contrôle strict (alt, caption, metaTitle, metaDescription, aiSummary, embedTitle…) :
 * refuse aussi tout montant en euros.
 */
export const FORBIDDEN_CLAIMS = new RegExp(`(?:${MONTANT_EUROS})|${AUTRES_PROMESSES}`, "i");

/**
 * Contrôle de la description : les chiffres d'un cas client (« évite 8 400 €/an »,
 * « de 300 € à 50 € par semaine ») sont tolérés, le reste reste interdit.
 */
export const FORBIDDEN_CLAIMS_SANS_PRIX = new RegExp(AUTRES_PROMESSES, "i");

/** Choisit la regex selon le champ : seule « description » tolère les montants. */
export function forbiddenClaimsFor(champ: string): RegExp {
  return champ === "description" ? FORBIDDEN_CLAIMS_SANS_PRIX : FORBIDDEN_CLAIMS;
}
