/**
 * Price-gate — garde-fou post-génération anti-prix-non-SSOT (Sprint Pricing SSOT
 * 2026-05-29, Phase 3).
 *
 * Doctrine Will : `src/content/pricing.ts` est la SEULE source de vérité des
 * tarifs. Tout contenu généré (villes, blog, landing…) ne doit citer QUE :
 *   - des tokens `{{price:<tierId>}}` (résolus au rendu — pas de « € » littéral) ;
 *   - ou un montant € dont la VALEUR existe dans pricing.ts (SSOT) ET reste affichable
 *     au public — depuis R7 (08/11/2026), la Journée IA seule.
 * Tout autre montant € (ex « 3 500 € » inventé, « 8 000 € » périmé) est bloqué :
 * le quality-gate régénère plutôt que de publier un prix qui contredit la SSOT.
 *
 * Réutilise `PATTERN_AMOUNT_EUR` (fact-check/claims-extractor) et l'allowlist
 * dérivée de `pricing.ts`. Branché dans `quality/doctrine-check.ts::checkDoctrine`.
 */
import {
  JOURNEE_IA_TIER,
  PRICING_CATEGORIES,
  UN_A_UN_TIERS,
  UN_A_UN_RECURRING_TIER,
  prixAffichable,
  type PricingTier,
} from "@/content/pricing";
import { SEUIL_REMBOURSEMENT_EUR } from "@/content/journee-ia-commun";
import { PATTERN_AMOUNT_EUR } from "../fact-check/claims-extractor";

/**
 * Ensemble des montants € autorisés dans un contenu à publier = les valeurs des
 * paliers dont le prix reste AFFICHABLE au public (`prixAffichable`, interrupteur R7).
 * Ordre de Williams du 08/11/2026 : seule la Journée IA (1 490 € HT) ; un montant de
 * la grille interne (audit, formation, coaching…) est désormais bloqué comme un
 * montant inventé. Les sous-paliers suivent leur palier parent. Construit une fois.
 */
const SSOT_AMOUNTS: ReadonlySet<number> = (() => {
  const set = new Set<number>();
  const groups: ReadonlyArray<ReadonlyArray<PricingTier>> = [
    ...Object.values(PRICING_CATEGORIES),
    UN_A_UN_TIERS,
    [UN_A_UN_RECURRING_TIER],
    [JOURNEE_IA_TIER],
  ];
  for (const group of groups) {
    for (const tier of group) {
      if (!prixAffichable(tier)) continue;
      for (const v of [tier.priceFlat, tier.priceFlatOnsite, tier.priceMin, tier.priceMax]) {
        if (typeof v === "number") set.add(v);
      }
      for (const sub of tier.subTiers ?? []) set.add(sub.priceFlat);
    }
  }
  return set;
})();

/** Vrai si la valeur est un montant de la source unique encore affichable au public. */
export function estMontantAffichable(valeur: number): boolean {
  return SSOT_AMOUNTS.has(valeur);
}

export interface PriceGateViolation {
  /** Le montant en dur tel qu'écrit (ex « 3 500 € HT »). */
  readonly amount: string;
  /** La valeur numérique extraite (ex 3500). */
  readonly value: number;
}

/** Vrai si le montant capturé est en euros (≠ $, USD…). */
function isEuro(raw: string): boolean {
  return /€|\bEUR\b|euros?/i.test(raw);
}

/**
 * Découpe en phrases : fin de bloc HTML, `.`/`!`/`?` suivis d'un blanc, `;`, saut de ligne.
 * Les balises en ligne (`<strong>`…) ne coupent pas ; un nombre « 1.490 » non plus.
 * Renvoie le texte nettoyé (accents retirés, balises remplacées) et les bornes des phrases.
 */
function phrasesDe(text: string): { norme: string; bornes: Array<[number, number]> } {
  const norme = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘]/g, "'")
    .replace(/<\/(?:p|li|h[1-6]|td|th|div|tr|blockquote)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, " ");
  const bornes: Array<[number, number]> = [];
  let debut = 0;
  const coupe = /(?<=[.!?])\s+|[;\n]/g;
  let m: RegExpExecArray | null;
  while ((m = coupe.exec(norme)) !== null) {
    bornes.push([debut, m.index]);
    debut = m.index + m[0].length;
  }
  bornes.push([debut, norme.length]);
  return { norme, bornes };
}

/** Un mot de prix n'importe où dans la phrase : le montant est un tarif, jamais une sanction. */
const MOT_DE_PRIX =
  /\b(?:tarifs?|prix|couten?t|factur\w*|devis|forfaits?|ht|ttc|offres?|abonnements?|investissement|seulement)\b|a partir de|par (?:jour|mois|an|personne|participant|stagiaire|session|heure)\b|\/(?:jour|mois|an|personne|heure)\b|journee ia|rendez-vous/i;
/** Un nom de prestation accolé au montant (≤ 30 caractères) : « audit à 3 500 € », « 3 500 € pour la formation ». */
const NOM_DE_PRESTATION =
  /\b(?:audits?|formations?|coaching|accompagnements?|prestations?|ateliers?|journees?|axion\w*|notre|nos|chez nous)\b/i;
const PORTEE_PRESTATION = 30;

/** Seuil : un plafond légal se compte en millions d'euros, jamais en quelques milliers. */
const SEUIL_SANCTION_EUR = 1_000_000;

/**
 * Le texte juste AVANT le montant doit FINIR par « amende(s) / sanction(s) » (éventuellement suivi de
 * « de », « pouvant atteindre », « jusqu'à », « : »…). Aucun autre mot entre le marqueur et le montant.
 */
const MARQUEUR_AVANT_MONTANT =
  /\b(?:amendes?|sanctions?)(?:\s+administratives?)?(?:\s+(?:pouvant|peut|peuvent|allant|va|vont)\s+(?:atteindre|aller\s+jusqu'a|monter\s+jusqu'a|s'elever\s+a|jusqu'a))?(?:\s*:|\s+(?:de|a|d'un\s+montant\s+(?:maximal\s+)?de|maximale?\s+de|plafonnee?\s+a|jusqu'a))?(?:\s+jusqu'a)?\s*$/i;
/** Ou le montant est suivi directement de « d'amende » / « de sanction ». */
const MARQUEUR_APRES_MONTANT = /^(?:os)?\s*(?:d'|de\s+)(?:amendes?|sanctions?)\b/i;
/** Un pourcentage du chiffre d'affaires dans la même phrase : la signature d'un plafond légal. */
const POURCENTAGE_CA =
  /\d{1,3}(?:[,.]\d{1,2})?\s*%\s*(?:du|de\s+son|de\s+leur|de\s+votre|de\s+l')?\s*(?:total\s+(?:du\s+)?)?chiffre\s+d'affaires/i;

/**
 * Même motif que `PATTERN_AMOUNT_EUR`, qui ne voit pas « 3500 € » écrit sans séparateur. Élargi ici
 * seulement : le contrôle des faits garde son motif, aucun fait de plus n'est à vérifier.
 */
const MONTANT_AVEC_OU_SANS_SEPARATEUR = PATTERN_AMOUNT_EUR.source.replace(
  "\\d{1,3}(?:[\\s.,]\\d{3})*",
  "(?:\\d{4,}|\\d{1,3}(?:[\\s.,]\\d{3})*)",
);

/**
 * Suite d'un mot dont « Eur » n'est que le début : « 2025 Eurostat », « 2026 Euribor », « 2024 EURL ».
 * On reconnaît les fins de prix, peu nombreuses (« euros », « eurosHT », « EURTTC »), pas les mots.
 */
const SUITE_DE_MOT_EN_EUR = /^(?!(?:os?)?(?:ht(?:va)?|ttc)?(?!\p{L}))\p{L}/iu;

/** Montant en euros d'un texte capturé (« 35 M€ », « 7,5 M€ », « 35 000 000 € ») ; NaN si illisible. */
function montantEnEuros(raw: string): number {
  const brut = raw.toLowerCase();
  const num = brut.match(/^(?:\d{4,}|\d{1,3}(?:[\s.,]\d{3})*)(?:[,.]\d+)?/)?.[0] ?? "";
  if (num === "") return Number.NaN;
  if (/m\s*€\s*$/.test(brut))
    return Number.parseFloat(num.replace(/\s/g, "").replace(",", ".")) * 1e6;
  if (/k\s*€\s*$/.test(brut))
    return Number.parseFloat(num.replace(/\s/g, "").replace(",", ".")) * 1e3;
  // Les centimes ne comptent pas : « 10000,00 € » vaut 10 000, pas un million.
  return Number.parseInt(num.replace(/[.,]\d{1,2}$/, "").replace(/[^\d]/g, ""), 10);
}

/**
 * Vrai SEULEMENT pour une formulation légale très étroite : le montant (≥ 1 M€) est IMMÉDIATEMENT lié à
 * « amende » ou « sanction » (le texte juste avant finit par ce mot, ou « d'amende » suit) ET la phrase
 * porte un pourcentage du chiffre d'affaires. Tout le reste est refusé : un prix de prestation accompagné du
 * mot « amende » ne passe jamais (« pour éviter l'amende, comptez 2 900 € » → 2 900 € < 1 M€, non adjacent).
 */
function estSanctionLegale(phrase: string, pos: number, longueur: number, raw: string): boolean {
  if (!(montantEnEuros(raw) >= SEUIL_SANCTION_EUR)) return false;
  if (!POURCENTAGE_CA.test(phrase)) return false;
  if (MOT_DE_PRIX.test(phrase)) return false;
  const avant = phrase.slice(Math.max(0, pos - PORTEE_PRESTATION), pos);
  const apres = phrase.slice(pos + longueur, pos + longueur + PORTEE_PRESTATION);
  if (NOM_DE_PRESTATION.test(avant) || NOM_DE_PRESTATION.test(apres)) return false;
  const tout = phrase.slice(0, pos);
  const reste = phrase.slice(pos + longueur);
  return MARQUEUR_AVANT_MONTANT.test(tout) || MARQUEUR_APRES_MONTANT.test(reste);
}

/*
 * Seuil de la garantie de la Journée IA : des GAINS, pas un prix. Motifs lus sur un texte sans
 * accents, apostrophes droites ; le montant doit être accolé à la construction qui le dit seuil.
 */
const GAINS_SOUS_LE_SEUIL =
  /\bgains?(\s+identifies?)?(?:\s+(?:dans\s+(?:votre|le)\s+rapport|par\s+an|pendant\s+la\s+journee))*\s+(?:n'atteignent\s+pas|n'atteint\s+pas|(?:sont|restent)\s+(?:inferieurs?\s+a|sous|en\s+dessous\s+de))\s+$/i;
const SEUIL_NOMME =
  /\bseuil\s+(?:de\s+gains\s+identifies|de\s+remboursement\s+de\s+la\s+journee\s+ia)\s+(?:est\s+de|est\s+fixe\s+a|de|:)\s+$/i;
const AU_MOINS_AVANT = /\b(?:au\s+moins|moins\s+de)\s+$/i;
const GAINS_APRES = /^(?:\s*ht\b)?(?:\s+par\s+an)?\s+de\s+gains\s+identifies\b/i;
const JOURNEE_REMBOURSEE = /\bjournee\b[^]*\brembours|\brembours[^]*\bjournee\b/i;
/** Une autre offre de la maison : la garantie n'est pas la sienne. */
const AUTRE_OFFRE =
  /\b(?:(?:notre|nos)\s+(?:audits?|formations?|coachings?|accompagnements?|automatisations?|ateliers?)|coachings?|abonnements?|audit\s+(?:ia\s+)?(?:approfondi|flash))\b/i;
/** Mot de prix dans la proposition qui porte le montant : c'est un tarif. */
const PRIX_ANNONCE = /\b(?:factur\w*|cout\w*|tarifs?|prix|comptez|payez|devis)\b/i;
/** Un résultat annoncé (clients, moyenne) n'est pas un seuil. */
const RESULTAT_ANNONCE = /\b(?:clients?|obtiennent|obtenu\w*|en\s+moyenne)\b/i;
/** Après le montant : une autre unité qu'un an, ou un montant TTC. */
const PAS_UN_SEUIL_ANNUEL =
  /^\s*(?:ttc\b|(?:ht\s+)?par\s+(?:mois|jour|personne|participant|stagiaire|session|heure)\b)/i;

/**
 * Vrai SEULEMENT si ce montant est le seuil officiel (`SEUIL_REMBOURSEMENT_EUR`), en euros, et que
 * sa phrase le présente comme un seuil de gains identifiés ou de remboursement de la Journée IA.
 * Chaque montant est jugé seul : les autres montants de la phrase le restent. Au moindre doute : faux.
 */
export function estSeuilGarantieJourneeIA(phrase: string, pos: number, raw: string): boolean {
  if (!/^\d[\d\s.,]*(?:€|eur|euros?)$/i.test(raw)) return false; // « k€ », « M€ », $ : non
  if (montantEnEuros(raw) !== SEUIL_REMBOURSEMENT_EUR) return false;
  if (AUTRE_OFFRE.test(phrase) || RESULTAT_ANNONCE.test(phrase)) return false;
  const avant = phrase.slice(0, pos);
  // Le motif des montants s'arrête à « eur » : la fin de « euros » est retirée de la suite.
  const apres = phrase.slice(pos + raw.length).replace(/^os?\b/i, "");
  if (PAS_UN_SEUIL_ANNUEL.test(apres)) return false;
  const sousLeSeuil = GAINS_SOUS_LE_SEUIL.exec(avant);
  if (sousLeSeuil) return sousLeSeuil[1] !== undefined || JOURNEE_REMBOURSEE.test(phrase);
  if (SEUIL_NOMME.test(avant)) return true;
  // « au moins 10 000 € HT de gains identifiés » : jamais dans une proposition qui annonce un prix.
  const proposition = avant.split(/[,:;()]|€|\beuros?\b/i).at(-1) ?? "";
  return AU_MOINS_AVANT.test(avant) && GAINS_APRES.test(apres) && !PRIX_ANNONCE.test(proposition);
}

/**
 * Scanne un texte généré et retourne les montants € qui NE sont PAS dans la
 * SSOT. Les tokens `{{price:…}}` ne contiennent pas de « € » → jamais flaggés.
 * Exception étroite, SUR DEMANDE seulement (`sanctionsLegalesTolerees`, faux par défaut : le contrôle
 * de conformité reste prudent partout ailleurs) : seule une formulation légale étroite passe : montant ≥ 1 M€ immédiatement lié
 * à « amende »/« sanction » ET pourcentage du chiffre d'affaires dans la phrase (« amende de 35 M€ ou 7 % du
 * chiffre d'affaires ») ; voir `estSanctionLegale`. Tout le reste est refusé.
 */
export function findNonSsotPrices(
  text: string,
  opts: { readonly sanctionsLegalesTolerees?: boolean } = {},
): PriceGateViolation[] {
  const violations: PriceGateViolation[] = [];
  const { norme, bornes } = phrasesDe(text);
  const re = new RegExp(MONTANT_AVEC_OU_SANS_SEPARATEUR, "gi"); // instance locale (lastIndex)
  let m: RegExpExecArray | null;
  while ((m = re.exec(norme)) !== null) {
    const raw = m[0];
    if (!isEuro(raw)) continue; // ignore $ / USD
    if (/eur$/i.test(raw) && SUITE_DE_MOT_EN_EUR.test(norme.slice(re.lastIndex))) continue;
    // « 1490,00 € » vaut 1490, pas 149000.
    const entier = raw.replace(/[.,]00(?=\s*(?:€|eur))/i, "");
    const value = Number.parseInt(entier.replace(/[^\d]/g, ""), 10);
    if (!Number.isFinite(value)) continue;
    if (SSOT_AMOUNTS.has(value)) continue; // montant SSOT → OK
    const b = bornes.find(([d, f]) => m!.index >= d && m!.index < Math.max(f, d + 1)) ?? [
      0,
      norme.length,
    ];
    const phrase = norme.slice(b[0], b[1]);
    if (estSeuilGarantieJourneeIA(phrase, m.index - b[0], raw)) continue; // garantie → pas un prix
    if (
      opts.sanctionsLegalesTolerees === true &&
      estSanctionLegale(phrase, m.index - b[0], raw.length, raw)
    )
      continue; // sanction légale → OK
    violations.push({ amount: raw.trim(), value });
  }
  return violations;
}

/** Vrai si le texte ne contient aucun prix € hors-SSOT. */
export function passesPriceGate(text: string): boolean {
  return findNonSsotPrices(text).length === 0;
}
