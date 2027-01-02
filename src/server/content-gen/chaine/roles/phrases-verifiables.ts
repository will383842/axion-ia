/**
 * Découpage en phrases et ce que le CODE tient pour vérifiable, partagé par le vérificateur de faits
 * et la vérification ciblée. Module PUR.
 */

import { CONDITION_GARANTIE, GARANTIE_PHRASE } from "@/content/journee-ia-commun";
import { decouperEnPhrases } from "./abreviations";
import { nombresDe } from "./nombres";
import { masquerNormes } from "./noms-de-normes";
import { formeOffre, PHRASE_PRIX_OFFRE } from "./offre-maison";

export const phrases = (t: string) =>
  decouperEnPhrases(t, /(?<=[.!?])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

export const LOI = /\b(loi|décret|règlement|directive|ordonnance)\b|\barticle\s+[LRD]\.?\s?\d/i;

/** « Règlement » au sens de paiement : ce n'est pas un texte de loi. Retiré avant `LOI`, lui seul. */
export const PAIEMENT =
  /(?:(?<!\p{L})(?:conditions?|d[ée]lais?|modes?|moyens?|dates?|[ée]ch[ée]ances?|facilit[ée]s?)\s+de\s+r[èe]glements?|(?<!\p{L})r[èe]glements?\s+(?:(?:(?:de\s+(?:la|ses|vos|nos|leurs|chaque)|des|de|d['’]une)\s+)?factures?|(?:du\s+fournisseur|des\s+fournisseurs)|comptant|par\s+virements?))(?!\p{L})(?!\s*(?:\(\s*(?:UE|CE)|europ[ée]en|int[ée]rieur|g[ée]n[ée]ral))/giu;

/**
 * Des tiers pris en sujet pluriel : « Les guides s'arrêtent… », « Les chiffres des éditeurs… ».
 * « articles » en est absent : ce sont aussi les articles d'une loi.
 */
const TIERS =
  "(?:éditeurs|guides|sites|comparatifs|concurrents|prestataires|vendeurs|simulateurs|blogs|tutoriels|pages concurrentes)";
const SUR_LES_TIERS = new RegExp(
  `^[«"“\\s]*(?:(?:et|mais|or|car)\\s+)?(?:les|des|certains|beaucoup de|la plupart des|bien des)\\s+(?:(?:chiffres|calculs|exemples|modèles|promesses|démonstrations)\\s+des\\s+)?(?:autres\\s+)?${TIERS}(?![\\p{L}-])`,
  "iu",
);
/** Nos pages citées comme preuve. */
const SUR_NOS_PAGES = /(?<![\p{L}])nos (?:cas|exemples|études de cas)(?![\p{L}])/iu;

/** Généralité sur des tiers ou sur nos pages : une affirmation à prouver. Une question n'en est pas une. */
export const affirmeSurAutrui = (phrase: string): boolean =>
  !/\?\s*$/u.test(phrase) && (SUR_LES_TIERS.test(phrase) || SUR_NOS_PAGES.test(phrase));

export function estVerifiable(phrase: string): boolean {
  return (
    affirmeSurAutrui(phrase) ||
    nombresDe(masquerNormes(phrase)).some((n) => n.notable || n.annee) ||
    LOI.test(phrase.replace(PAIEMENT, " "))
  );
}

/** La proposition recopiée mot pour mot (`offre-maison.ts`), phrase à phrase comme l'article. */
const PHRASES_DE_L_OFFRE = new Set(
  [PHRASE_PRIX_OFFRE, GARANTIE_PHRASE, CONDITION_GARANTIE].flatMap((t) =>
    [t, ...phrases(t)].map(formeOffre),
  ),
);
export const estOffre = (phrase: string) => PHRASES_DE_L_OFFRE.has(formeOffre(phrase));
