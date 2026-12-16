/**
 * Content Generator — métas à la publication (audit SEO/GEO, défaut P5).
 *
 * Module PUR. Il corrige seulement ce qui se corrige sans rien inventer :
 *  - metaDescription trop longue : coupée à la dernière limite de mot, pas au milieu d'un mot ;
 *  - metaTitle sans le mot-clé alors que le titre l'a : le metaTitle devient le titre (≤ 70) ;
 *  - metaTitle ou metaDescription déjà portés par un autre article : repli sur le titre
 *    (metaTitle) ou sur la réponse directe (metaDescription), si le repli est libre.
 * Un titre déjà pris, ou un repli lui aussi pris, n'est PAS réécrit : il est rapporté.
 */

import { keywordPresentInText } from "../shared/keyword-match";

export const LIMITE_TITRE = 255;
export const LIMITE_META_TITRE = 70;
export const LIMITE_META_DESCRIPTION = 160;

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
    if (keywordPresentInText(mot, title)) {
      metaTitle = couperAuMot(title, LIMITE_META_TITRE);
      corrections.push(`metaTitle remplacé par le titre (mot-clé « ${mot} »)`);
    } else {
      restes.push(`metaTitle sans le mot-clé « ${mot} » (le titre non plus)`);
    }
  }

  if (prises.metaTitres.has(cleUnicite(metaTitle))) {
    const repli = couperAuMot(title, LIMITE_META_TITRE);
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
    const repli = couperAuMot(entree.directAnswer ?? "", LIMITE_META_DESCRIPTION);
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
