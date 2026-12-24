/**
 * Promesses interdites dans les textes publics de la galerie (règles de fer de Will) :
 * pas de prix ni de montant d'offre, pas de « garanti », pas de superlatif,
 * pas de nombre de consultants (Axion-IA est une entreprise avec des collaborateurs),
 * pas de frais de déplacement, pas de « OÜ » ni d'Estonie (Axion IA SAS est française),
 * pas de chiffres promis, Grenoble seulement sur sa propre fiche.
 */

import { premierInterditDerive } from "@/lib/contenu/interdits-publication";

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

const NB = String.raw`(?:\d+|${NOMBRES_EN_LETTRES})`;
const COLLAB = String.raw`collaborat(?:eur|rice|or)s?`;

/** « leader » n'est refusé que comme qualification (pas « leader de son équipe »). */
const LEADER = [
  String.raw`\b(?:le|la|les|the|un|une)\s+leaders?\b(?!\s+(?:d['’]\s*[ée]quipe|de\s+(?:son|sa|ses|leur|leurs|cette|l['’]\s*[ée]quipe)\b))`,
  String.raw`\bleaders?\s+(?:(?:du|des|de\s+la|de\s+l['’]|de|en|in|of\s+the|of)\s*)?(?:march[ée]|market|secteur|domaine|IA\b|AI\b|intelligence\s+artificielle|formation|fran[çc]ais|europ[ée]en|mondial)`,
  String.raw`\b(?:market|AI|industry|world)\s+leaders?\b`,
].join("|");

/**
 * Multiplicateur « x10 » / « 10x ». Les dimensions (« 3 x 4 ») et « x86 » / « x64 » sont exclues.
 * Il n'est refusé que s'il porte sur un résultat, ou s'il termine un segment de phrase.
 */
const FOIS = String.raw`(?:(?<![\w])(?<!\d\s)[x×]\s?(?!(?:86|64)(?!\d))\d+(?!\w)|(?<![\w])\d+\s?x(?!\w)(?!\s?\d))`;
const RESULTAT = String.raw`(?<![a-zà-ÿ])(?:productivit|CA\b|chiffre|r[ée]sultat|ventes|marge|croissance|plus\s+vite|plus\s+rapide|revenue|results?\b|sales\b|faster)`;
const MULTIPLICATEUR = [
  `${FOIS}(?=[^.!?;|]{0,30}?${RESULTAT})`,
  `${RESULTAT}[^.!?;|]{0,30}?${FOIS}`,
  `${FOIS}${String.raw`(?=\s*(?:$|[.,;:!?)\]|»"…]|[-–—]\s))`}`,
].join("|");

/**
 * « dès 490 » : refusé seulement quand le nombre est une somme (devise, HT/TTC, fin de segment ou
 * ponctuation). « dès 8h30 », « dès 10 salariés » ou « dès 1er janvier » restent acceptés.
 */
const DES_SOMME = String.raw`\bd[è]s\s+(?!(?:19|20)\d\d\b)\d+(?:[\s.,]\d{3})*(?:[.,]\d{1,2})?(?=\s*(?:€|(?:euros?|EUR|HT|TTC)\b|$|[.,;:!?)\]|»"…/\-–—](?!\d)))`;

/**
 * « 490 » seul (tarif disparu), avec ou sans devise : « dès 490 par mois ». Restent acceptés les
 * nombres qui le contiennent (« 1 490 », « 1490 », « 490 000 »), les numéros et les dimensions.
 */
const TARIF_DISPARU = String.raw`(?<![\w.,])(?<!\d[\s-])(?<![x×*]\s?)490(?:[.,]\d{1,2})?(?!\w|[.,]\d|[\s-]\d\d|\s*[x×*]\s*\d|\s*(?:px|pixels?|mm|cm|dpi|ko|kb|mo|km|kg)(?![a-z]))`;

/**
 * Promesses interdites, quel que soit le champ. Chaque motif vise la promesse, pas le mot nu
 * (« garantir la confidentialité », « une meilleure lisibilité », « deux collaborateurs autour
 * d'une table » restent acceptés).
 */
const AUTRES_PROMESSES = [
  // Garanti : seulement la promesse de résultat, de ROI, de gain, de satisfaction ou de remboursement.
  String.raw`\b(?:ROI|r[ée]sultats?|gains?|satisfaction|rembours\w*)\s+garanti\w*`,
  String.raw`\bgaranti(?:e|s|es)?\s+(?:de\s+|d')?(?:r[ée]sultat|ROI|gain|satisf)`,
  String.raw`\bgarant(?:ir|it|issons|issez|issent)\s+(?:le\s+|les\s+|un\s+|une\s+|des\s+|votre\s+|vos\s+|d')?(?:r[ée]sultats?|ROI|gains?|satisfaction|rentabilit[ée])`,
  String.raw`satisfait\s+ou\s+rembours`,
  String.raw`\bguaranteed\b`,
  String.raw`\bguarantees?\s+(?:the\s+|your\s+)?(?:results?|ROI|gains?|satisfaction|success)`,
  String.raw`\bmoney[\s-]?back\s+guarantee`,
  // Superlatifs, classements, leader.
  String.raw`\b(?:le|la|les)\s+meilleur(?:e|s|es)?\b`,
  String.raw`\bthe\s+best\b`,
  String.raw`\b(?:le|la|les)\s+plus\s+(?:performant|rapide|efficace|fiable|innovant|puissant|complet|s[ée]curis[ée]|avanc[ée]|r[ée]put[ée]|reconnu|populaire|[ée]conomique|intelligent)\w*`,
  String.raw`\bthe\s+most\s+(?:powerful|advanced|innovative|reliable|efficient|trusted|complete|popular)\b`,
  String.raw`\bnum[ée]ro\s+(?:un|1)\b`,
  String.raw`\bn\s*[°º]\s*1\b`,
  String.raw`\bnumber\s+(?:one|1)\b`,
  String.raw`\bno\.\s*1\b`,
  LEADER,
  // Nombre de consultants (jamais), ou d'effectif présenté comme une force de frappe.
  String.raw`\b${NB}\s+consultant(?:e)?s?\b`,
  String.raw`(?<![a-z])(?:[ée]quipe|team)\s+(?:de|of)\s+${NB}\s+(?:\w+\s+)?${COLLAB}\b`,
  String.raw`\b${NB}\s+${COLLAB}\s+(?:experts?|exp[ée]riment\w*|certifi\w*)`,
  // Frais de déplacement.
  String.raw`\bfrais\s+de\s+d[ée]placement\b`,
  String.raw`\btravel\s+fees?\b`,
  // Entité juridique : SAS française, jamais OÜ ni Estonie.
  String.raw`(?<![a-z])o\u00dc(?![a-z])`,
  String.raw`\bestonie\b`,
  String.raw`\bestonia\b`,
  // Chiffres promis : « +30 % de CA », « -40 % de charges », « x10 », « dès 490 ».
  String.raw`(?<![\w])[+\-−–]\s*\d+(?:[.,]\d+)?\s*%`,
  String.raw`\b\d+(?:[.,]\d+)?\s*%\s+(?:de|d')\s*(?:CA\b|chiffre|charges|marge|croissance|productivit|co[uû]ts?\b|ventes)`,
  MULTIPLICATEUR,
  DES_SOMME,
  TARIF_DISPARU,
].join("|");

const GRENOBLE = String.raw`\bgrenoble\b`;

/**
 * Contrôle strict, tous champs (alt, caption, description, metaTitle, metaDescription, aiSummary,
 * embedTitle, mots-clés…) : refuse tout montant en euros et toutes les promesses interdites.
 * Ne contrôle pas Grenoble (voir `forbiddenClaimsFor`).
 */
export const FORBIDDEN_CLAIMS = new RegExp(`(?:${MONTANT_EUROS})|${AUTRES_PROMESSES}`, "i");

/** Même contrôle, qui refuse en plus « Grenoble » (toute fiche autre que celle de Grenoble). */
export const FORBIDDEN_CLAIMS_HORS_GRENOBLE = new RegExp(
  `(?:${MONTANT_EUROS})|${AUTRES_PROMESSES}|${GRENOBLE}`,
  "i",
);

/** Contexte d'une image : slug de la fiche et/ou ville (géolocalisation). */
export interface ForbiddenClaimsContext {
  slug?: string | null;
  ville?: string | null;
}

/** Segment « grenoble » du slug, hors « près de » / « autour de » (fiche d'une autre ville). */
const SLUG_GRENOBLE = /(?<!pres-de|autour-de|near|around)(?:^|-)grenoble(?![a-z])/i;

/** Vrai si le contexte est la fiche Grenoble (slug ou ville). */
export function estFicheGrenoble(contexte?: ForbiddenClaimsContext): boolean {
  if (!contexte) return false;
  return SLUG_GRENOBLE.test(contexte.slug ?? "") || /^\s*grenoble\b/i.test(contexte.ville ?? "");
}

/**
 * Regex de contrôle d'un champ. Aucun champ ne tolère de montant (la description non plus).
 * « Grenoble » est refusé partout sauf quand le contexte est la fiche Grenoble.
 */
export function forbiddenClaimsFor(_champ: string, contexte?: ForbiddenClaimsContext): RegExp {
  return estFicheGrenoble(contexte) ? FORBIDDEN_CLAIMS : FORBIDDEN_CLAIMS_HORS_GRENOBLE;
}

/** Texte refusé avec un peu de contexte, pour le message d'erreur ou le journal ; sinon `null`. */
export function extraitRefuse(regex: RegExp, texte: string): string | null {
  const trouve = regex.exec(texte);
  if (!trouve) return null;
  return texte.slice(Math.max(0, trouve.index - 20), trouve.index + trouve[0].length + 20).trim();
}

/**
 * Garde d'un champ de la galerie : les promesses ci-dessus, puis la liste commune du site
 * (AUD-L2).
 */
export function extraitRefuseImage(
  champ: string,
  contexte: ForbiddenClaimsContext | undefined,
  texte: string,
): string | null {
  return (
    extraitRefuse(forbiddenClaimsFor(champ, contexte), texte) ??
    // « slogan-recopie » vise les articles : la galerie reprend une phrase du site.
    premierInterditDerive(texte, ["slogan-recopie"])?.extrait ??
    null
  );
}
