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

/** Un montant est une sanction : amende, sanction, pénalité, ou « jusqu'à … du chiffre d'affaires ». */
const MARQUEUR_SANCTION = /\b(?:amendes?|sanctions?|sanctionn\w*|penalites?)\b/i;
const MARQUEUR_PLAFOND_CA = /jusqu'a\b[^.]*chiffre d'affaires/i;
/** Portée (caractères) autour du montant où doit se trouver le marqueur de sanction. */
const PORTEE_SANCTION = 70;
/** Portée autour du montant où un nom de prestation le rend suspect (« audit à 3 500 € »). */
const PORTEE_PRESTATION = 30;

/** Un mot de prix n'importe où dans la phrase : le montant est un tarif, jamais une sanction. */
const MOT_DE_PRIX =
  /\b(?:tarifs?|prix|couten?t|factur\w*|devis|forfaits?|ht|ttc|offres?|abonnements?|investissement|seulement)\b|a partir de|par (?:jour|mois|an|personne|participant|stagiaire|session|heure)\b|\/(?:jour|mois|an|personne|heure)\b|journee ia|rendez-vous/i;
/** Un nom de prestation accolé au montant (≤ 30 caractères) : « audit à 3 500 € », « 3 500 € pour la formation ». */
const NOM_DE_PRESTATION =
  /\b(?:audits?|formations?|coaching|accompagnements?|prestations?|ateliers?|journees?|axion\w*|notre|nos|chez nous)\b/i;

/**
 * Vrai si le montant est CLAIREMENT une sanction ou un plafond légal : sa phrase porte un marqueur
 * de sanction à proximité (amende, sanction, pénalité, « jusqu'à … du chiffre d'affaires ») ET aucun
 * mot de prix dans la phrase, ni nom de prestation accolé au montant. Dans le doute : refusé.
 */
function estSanctionLegale(phrase: string, pos: number, longueur: number): boolean {
  if (MOT_DE_PRIX.test(phrase)) return false;
  const avant = phrase.slice(Math.max(0, pos - PORTEE_PRESTATION), pos);
  const apres = phrase.slice(pos + longueur, pos + longueur + PORTEE_PRESTATION);
  if (NOM_DE_PRESTATION.test(avant) || NOM_DE_PRESTATION.test(apres)) return false;
  const voisinage = phrase.slice(
    Math.max(0, pos - PORTEE_SANCTION),
    pos + longueur + PORTEE_SANCTION,
  );
  return MARQUEUR_SANCTION.test(voisinage) || MARQUEUR_PLAFOND_CA.test(phrase);
}

/**
 * Scanne un texte généré et retourne les montants € qui NE sont PAS dans la
 * SSOT. Les tokens `{{price:…}}` ne contiennent pas de « € » → jamais flaggés.
 * Exception étroite, SUR DEMANDE seulement (`sanctionsLegalesTolerees`, faux par défaut : le contrôle
 * de conformité reste prudent partout ailleurs) : un montant qui est clairement une sanction ou un plafond légal
 * (35 M€ d'amende de l'AI Act, par exemple) n'est pas un prix d'Axion-IA ; voir `estSanctionLegale`.
 */
export function findNonSsotPrices(
  text: string,
  opts: { readonly sanctionsLegalesTolerees?: boolean } = {},
): PriceGateViolation[] {
  const violations: PriceGateViolation[] = [];
  const { norme, bornes } = phrasesDe(text);
  const re = new RegExp(PATTERN_AMOUNT_EUR.source, "gi"); // instance locale (lastIndex)
  let m: RegExpExecArray | null;
  while ((m = re.exec(norme)) !== null) {
    const raw = m[0];
    if (!isEuro(raw)) continue; // ignore $ / USD
    const value = Number.parseInt(raw.replace(/[^\d]/g, ""), 10);
    if (!Number.isFinite(value)) continue;
    if (SSOT_AMOUNTS.has(value)) continue; // montant SSOT → OK
    const b = bornes.find(([d, f]) => m!.index >= d && m!.index < Math.max(f, d + 1)) ?? [
      0,
      norme.length,
    ];
    const phrase = norme.slice(b[0], b[1]);
    if (
      opts.sanctionsLegalesTolerees === true &&
      estSanctionLegale(phrase, m.index - b[0], raw.length)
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
