/**
 * Pilotage SEO/GEO — cohérence des faits « canon » (module PUR, aucun modèle, aucun réseau).
 *
 * Les faits sont LUS dans `pricing.ts` et `journee-ia-commun.ts` : jamais recopiés ici.
 * Si l'un de ces fichiers change, la comparaison suit toute seule.
 */

import { JOURNEE_IA_TIER } from "../adaptateur/axion-content-pricing";
import { DELAI_RAPPORT_JOURS_OUVRES } from "../adaptateur/axion-content-journee-ia-commun";
import {
  detecterInterditsSurface,
  type CodeInterdit,
} from "../adaptateur/axion-lib-contenu-interdits-publication";

export interface FaitsCanon {
  /** Prix unique de la Journée IA, en euros. */
  readonly prixJourneeIaEur: number;
  /** Délai de remise du rapport, en jours ouvrés. */
  readonly delaiRapportJoursOuvres: number;
}

export type TypeDivergence = "prix-journee-ia" | "delai-rapport";

export interface DivergenceFait {
  readonly type: TypeDivergence;
  readonly attendu: number;
  readonly trouve: number;
  /** Phrase fautive (tronquée). */
  readonly extrait: string;
}

export interface InterditTrouve {
  readonly code: CodeInterdit;
  readonly extrait: string;
}

/** Lit les faits canon à la source. */
export function faitsCanon(): FaitsCanon {
  const prix = JOURNEE_IA_TIER.priceFlat;
  if (typeof prix !== "number" || !(prix > 0)) {
    throw new Error("faitsCanon : prix de la Journée IA absent de pricing.ts");
  }
  return {
    prixJourneeIaEur: prix,
    delaiRapportJoursOuvres: DELAI_RAPPORT_JOURS_OUVRES,
  };
}

function normaliser(t: string): string {
  return t.replace(/[   ]/g, " ").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

interface Montant {
  readonly valeur: number;
  /** Texte entre le montant précédent et celui-ci (ce qui l'annonce), puis juste après. */
  readonly avant: string;
  readonly apres: string;
}

/** Montants en euros d'une phrase normalisée : « 1 490 € », « 1490 euros », « 1.490 eur ». */
function montantsEuros(phrase: string): Montant[] {
  const out: Montant[] = [];
  const re =
    /(?<![\d.,])(\d{1,3}(?:[ .]\d{3}){1,4}|\d{1,12})(?:,\d{1,2})?\s*(?:€|eur\b|euros?\b)/gi;
  let fin = 0;
  for (const m of phrase.matchAll(re)) {
    const valeur = Number((m[1] ?? "").replace(/[ .]/g, ""));
    const apres = m.index + m[0].length;
    if (Number.isFinite(valeur)) {
      out.push({
        valeur,
        avant: phrase.slice(Math.max(fin, m.index - 120), m.index),
        apres: phrase.slice(apres, apres + 40),
      });
    }
    fin = apres;
  }
  return out;
}

/** Ce qui annonce un montant qui n'est PAS le prix de l'offre : prime, commission, frais, aide… */
const AUTRE_QUE_LE_PRIX =
  /\b(?:primes?|commissions?|remunerat\w*|bonus|recoi\w*|recev\w*|touche\w*|gagne\w*|revers\w*|acompte|dedui\w*|deduct\w*|remise|aide|subvention|frais|seuil|budget|chiffre d'affaires|economi\w*)\b/;
const SUITE_AUTRE_QUE_LE_PRIX =
  /^\s*(?:h\.?t\.?\s*)?(?:de|d'|en)\s*(?:primes?|commissions?|frais|remise|bonus)\b/;
/** La phrase parle d'un prix… */
const DIT_UN_PRIX = /\b(?:prix|tarifs?|cout\w*|factur\w*|forfait|a partir de|ht|ttc|hors taxes)\b/;
/** …ou le montant est accolé à l'offre : « la Journée IA à 990 € », « Journée IA : 990 € ». */
const ACCOLE_A_L_OFFRE = /journee ia[^\d€]{0,30}?(?:\ba\b|:|=|\(|,|—|–)\s*$/;
const ACCOLE_APRES = /^\s*(?:la|pour (?:la|une)) journee ia\b/;

/** Les montants d'une phrase qui donnent vraiment le PRIX de la Journée IA. */
function prixAnnonces(n: string): number[] {
  return montantsEuros(n)
    .filter(
      (m) =>
        !AUTRE_QUE_LE_PRIX.test(m.avant) &&
        !SUITE_AUTRE_QUE_LE_PRIX.test(m.apres) &&
        (DIT_UN_PRIX.test(n) || ACCOLE_A_L_OFFRE.test(m.avant) || ACCOLE_APRES.test(m.apres)),
    )
    .map((m) => m.valeur);
}

/**
 * Cherche, dans le texte visible d'une page, les faits canon qui divergent :
 *  - un montant en euros qui donne le PRIX de la Journée IA (ni prime, ni commission, ni frais) ;
 *  - un nombre de jours ouvrés dans une phrase qui parle du rapport.
 * Une phrase sans le sujet n'est jamais jugée (un autre prix peut être légitime).
 */
export function detecterFaitsDivergents(texte: string, canon: FaitsCanon): DivergenceFait[] {
  const phrases = texte.split(/(?<=[.!?…;])\s+|\n+/);
  const out: DivergenceFait[] = [];
  for (const phrase of phrases) {
    // « par rapport à » n'est pas le rapport remis au client.
    const n = normaliser(phrase).replace(/par rapport\b/g, " ");
    if (/journee ia/.test(n)) {
      // Une phrase qui contient déjà le prix canon peut citer d'autres montants (ex. le seuil de
      // déduction « 5 000 € ») : on ne juge que les phrases où AUCUN montant n'est le prix.
      const montants = prixAnnonces(n);
      if (montants.length > 0 && !montants.includes(canon.prixJourneeIaEur)) {
        for (const montant of montants) {
          out.push({
            type: "prix-journee-ia",
            attendu: canon.prixJourneeIaEur,
            trouve: montant,
            extrait: phrase.trim().slice(0, 200),
          });
        }
      }
    }
    if (/rapport/.test(n)) {
      for (const m of n.matchAll(/(\d+)\s+jours?\s+ouvres?/g)) {
        const jours = Number(m[1]);
        if (jours !== canon.delaiRapportJoursOuvres) {
          out.push({
            type: "delai-rapport",
            attendu: canon.delaiRapportJoursOuvres,
            trouve: jours,
            extrait: phrase.trim().slice(0, 200),
          });
        }
      }
    }
  }
  return out;
}

/**
 * Interdits de pure rédaction d'ARTICLES, légitimes sur une page : le slogan « Nous, si. » (accueil,
 * tour de France) et l'étiquette « TPE-PME ». Tout le reste — faux partenariat, faux témoignage,
 * fausse statistique — est interdit PARTOUT (aucun partenariat ni client nommé public).
 */
const CODES_REDACTION_ARTICLE: ReadonlySet<CodeInterdit> = new Set<CodeInterdit>([
  "slogan-recopie",
  "etiquette-tpe-pme",
]);

/**
 * Pages légales : un texte de droit nomme forcément l'adresse, l'immatriculation, les sous-traitants,
 * les frais prévus au contrat et les garanties juridiques. Ces règles visent les textes commerciaux :
 * là, c'est une fausse alerte. Toutes les autres règles restent actives sur ces pages.
 */
const PAGES_LEGALES: ReadonlySet<string> = new Set([
  "/fr/mentions-legales",
  "/fr/politique-confidentialite",
  "/fr/conditions-generales",
  "/fr/cookies",
]);
const CODES_PERMIS_PAGE_LEGALE: ReadonlySet<CodeInterdit> = new Set<CodeInterdit>([
  "ancrage-local",
  "siren-espace",
  "numero-legal",
  "reservation-paiement",
  "frais-deplacement",
  "frais-venue",
]);

/**
 * Formules juridiques des pages légales que la règle « promesse de résultat » prend pour une promesse :
 * l'absence de garantie, et la garantie de droit due au client. Le reste de la règle y reste actif.
 */
const GARANTIES_JURIDIQUES =
  /aucun (?:résultat|gain|succès) (?:n['’]est )?garanti|axion-?ia(?:\.com)? garantit (?=qu['’]elle détient|le client contre )/gi;

/** Outil d'affichage des offres de `/fr/carrieres` : gratuit pour de vrai, sans lien avec un financement. */
const PAGE_CARRIERES = "/fr/carrieres";
const OUTIL_GRATUIT = /100\s?% gratuit, sans compte/gi;

/** Mots interdits de la doctrine (source unique : `interdits-publication.ts`) dans un texte. */
export function detecterInterditsDoctrine(texte: string, chemin?: string): InterditTrouve[] {
  const legale = chemin !== undefined && PAGES_LEGALES.has(chemin);
  let page = texte;
  if (chemin === PAGE_CARRIERES) page = page.replace(OUTIL_GRATUIT, " ");
  if (legale) page = page.replace(GARANTIES_JURIDIQUES, " ");
  return detecterInterditsSurface({ page }, { actualite: false, financementPublicAutorise: false })
    .filter((i) => !CODES_REDACTION_ARTICLE.has(i.code))
    .filter((i) => !legale || !CODES_PERMIS_PAGE_LEGALE.has(i.code))
    .map((i) => ({ code: i.code, extrait: i.extrait }));
}
