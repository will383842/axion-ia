/**
 * Content Generator — métas à la publication (audit SEO/GEO, défaut P5).
 *
 * Module PUR. Il corrige seulement ce qui se corrige sans rien inventer :
 *  - metaDescription trop longue : coupée à la dernière limite de mot, pas au milieu d'un mot ;
 *  - metaTitle sans le mot-clé alors que le titre l'a : le metaTitle devient le titre (≤ 49, fin
 *    du titre gardée, sinon rien n'est remplacé) ;
 *  - metaTitle ou metaDescription déjà portés par un autre article : repli sur le titre
 *    (metaTitle) ou sur la réponse directe (metaDescription), si le repli est libre.
 * Un titre déjà pris, ou un repli lui aussi pris, n'est PAS réécrit : il est rapporté.
 */

import { keywordPresentInText } from "../shared/keyword-match";
import { formulesRefuseesTrouvees } from "../brand/formules-refusees";
import { clampTitle } from "./article-quality";

export const LIMITE_TITRE = 255;
export const LIMITE_META_TITRE = 70;
export const LIMITE_META_DESCRIPTION = 160;
/**
 * Longueur d'un metaTitle TIRÉ DU TITRE : celle que les générateurs posent (`clampTitle(…, 49)`),
 * le site ajoutant le nom de marque au `<title>`. 70 (la colonne) donnerait un `<title>` coupé.
 */
export const LIMITE_META_TITRE_REPLI = 49;

function dernierMot(t: string): string {
  const mots = cleUnicite(t).split(" ");
  return mots[mots.length - 1] ?? "";
}

/**
 * metaTitle tiré du titre, ou null s'il perd la FIN du titre : c'est là que vit le nom de la
 * ville (« … à Clermont-Ferrand ») ; la couper rendrait des metaTitles identiques d'une ville à
 * l'autre (cf. `clampTitle`). Ne rien remplacer vaut mieux qu'un doublon fabriqué.
 */
export function metaTitreDepuisTitre(title: string): string | null {
  const repli = clampTitle(title, LIMITE_META_TITRE_REPLI);
  if (!repli) return null;
  if (repli !== title.trim() && dernierMot(repli) !== dernierMot(title)) return null;
  return repli;
}

/** Méta-description tirée de la réponse directe ; null si elle porte une formule refusée. */
export function metaDescriptionDepuisReponse(directAnswer: string | null | undefined): string {
  const repli = couperAuMot(directAnswer ?? "", LIMITE_META_DESCRIPTION);
  return formulesRefuseesTrouvees(repli).length > 0 ? "" : repli;
}

/** Valeurs que `preparerMetas` peut écrire : à chercher parmi les autres articles. */
export function candidatsMetas(entree: MetasEntree): {
  titres: string[];
  metaTitres: string[];
  metaDescriptions: string[];
} {
  const title = couperAuMot(entree.title || "Sans titre", LIMITE_TITRE);
  const meta = entree.metaTitle?.trim() ? entree.metaTitle.trim() : title.slice(0, 70);
  const repli = metaTitreDepuisTitre(title);
  return {
    titres: [title],
    metaTitres: [meta, couperAuMot(meta, LIMITE_META_TITRE), ...(repli ? [repli] : [])],
    metaDescriptions: [
      (entree.metaDescription ?? "").trim(),
      couperAuMot(entree.metaDescription ?? "", LIMITE_META_DESCRIPTION),
      metaDescriptionDepuisReponse(entree.directAnswer),
    ].filter(Boolean),
  };
}

export interface MetasEntree {
  readonly title: string;
  readonly metaTitle: string;
  readonly metaDescription: string;
  readonly directAnswer?: string | null;
  readonly motCle?: string | null;
}

export interface MetasPrises {
  readonly titres: ReadonlySet<string>;
  readonly metaTitres: ReadonlySet<string>;
  readonly metaDescriptions: ReadonlySet<string>;
}

export interface MetasResultat {
  readonly title: string;
  readonly metaTitle: string;
  readonly metaDescription: string;
  /** Corrections appliquées, en clair (journal). */
  readonly corrections: readonly string[];
  /** Défauts non corrigés (journal) : mot-clé absent, titre ou méta non uniques. */
  readonly restes: readonly string[];
}

/** Clé de comparaison : minuscules, sans accent ni ponctuation, espaces réduits. */
export function cleUnicite(t: string): string {
  return (t ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Coupe à `max` caractères sur une limite de mot (jamais au milieu d'un mot). */
export function couperAuMot(s: string, max: number): string {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const brut = t.slice(0, max);
  const suite = t.charAt(max);
  const coupe = /\s/.test(suite) ? brut : brut.slice(0, Math.max(brut.lastIndexOf(" "), 0) || max);
  return coupe.replace(/[\s,;:(\-–—]+$/u, "").trimEnd();
}

export function preparerMetas(entree: MetasEntree, prises: MetasPrises): MetasResultat {
  const corrections: string[] = [];
  const restes: string[] = [];
  const title = couperAuMot(entree.title || "Sans titre", LIMITE_TITRE);
  let metaTitle = entree.metaTitle?.trim() ? entree.metaTitle.trim() : title.slice(0, 70);
  let metaDescription = (entree.metaDescription ?? "").trim();

  if (metaDescription.length > LIMITE_META_DESCRIPTION) {
    metaDescription = couperAuMot(metaDescription, LIMITE_META_DESCRIPTION);
    corrections.push("metaDescription coupée à une limite de mot");
  }
  if (metaTitle.length > LIMITE_META_TITRE) {
    metaTitle = couperAuMot(metaTitle, LIMITE_META_TITRE);
    corrections.push("metaTitle coupé à une limite de mot");
  }

  const mot = entree.motCle?.trim();
  if (mot && !keywordPresentInText(mot, metaTitle)) {
    const repli = keywordPresentInText(mot, title) ? metaTitreDepuisTitre(title) : null;
    if (repli && keywordPresentInText(mot, repli)) {
      metaTitle = repli;
      corrections.push(`metaTitle remplacé par le titre (mot-clé « ${mot} »)`);
    } else if (keywordPresentInText(mot, title)) {
      restes.push(`metaTitle sans le mot-clé « ${mot} » (titre trop long pour le remplacer)`);
    } else {
      restes.push(`metaTitle sans le mot-clé « ${mot} » (le titre non plus)`);
    }
  }

  if (prises.metaTitres.has(cleUnicite(metaTitle))) {
    const repli = metaTitreDepuisTitre(title) ?? "";
    const motOk = !mot || keywordPresentInText(mot, repli);
    if (
      repli &&
      cleUnicite(repli) !== cleUnicite(metaTitle) &&
      !prises.metaTitres.has(cleUnicite(repli)) &&
      motOk
    ) {
      metaTitle = repli;
      corrections.push("metaTitle déjà pris : remplacé par le titre");
    } else {
      restes.push("metaTitle déjà porté par un autre article");
    }
  }

  if (metaDescription && prises.metaDescriptions.has(cleUnicite(metaDescription))) {
    const repli = metaDescriptionDepuisReponse(entree.directAnswer);
    if (
      repli.length >= 70 &&
      cleUnicite(repli) !== cleUnicite(metaDescription) &&
      !prises.metaDescriptions.has(cleUnicite(repli))
    ) {
      metaDescription = repli;
      corrections.push("metaDescription déjà prise : remplacée par la réponse directe");
    } else {
      restes.push("metaDescription déjà portée par un autre article");
    }
  }

  if (prises.titres.has(cleUnicite(title))) restes.push("titre déjà porté par un autre article");

  return { title, metaTitle, metaDescription, corrections, restes };
}
