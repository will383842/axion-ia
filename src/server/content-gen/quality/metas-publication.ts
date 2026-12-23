/**
 * Content Generator — métas à la publication (audit SEO/GEO, défaut P5).
 *
 * Module PUR. Il corrige seulement ce qui se corrige sans rien inventer :
 *  - metaDescription trop longue : coupée à la dernière limite de mot, pas au milieu d'un mot ;
 *  - metaTitle sans le mot-clé alors que le titre l'a : le metaTitle devient le titre, coupé à 49
 *    comme le font les générateurs et la porte B11 (la page ajoute la marque) ;
 *  - metaTitle ou metaDescription déjà portés par un autre article : repli sur le titre
 *    (metaTitle) ou sur la réponse directe (metaDescription), si le repli est libre.
 * Un titre déjà pris, ou un repli lui aussi pris, n'est PAS réécrit : il est rapporté.
 */

import { keywordPresentInText } from "../shared/keyword-match";
import { META_LENGTH } from "../shared/meta-length";
import {
  extraireUniteEntiere,
  verifierMetaTitre,
  type DefautMetaTitre,
} from "../shared/titre-unique";

export const LIMITE_TITRE = 255;
export const LIMITE_META_TITRE = 70;
export const LIMITE_META_DESCRIPTION = 160;
/**
 * Un metaTitle de REMPLACEMENT (titre repris) suit la même borne que les générateurs et la porte B11
 * (`META_LENGTH.metaTitle.max`, 45 : la page ajoute la marque). `LIMITE_META_TITRE` (70) n'est que
 * la limite de la colonne : sans cela, la publication réécrivait un metaTitle de 38-45 jugé conforme
 * par la porte en un titre de 60-70 caractères.
 */
export const MAX_META_TITRE_REMPLACEMENT = META_LENGTH.metaTitle.max;
const LONGUEUR_TITRE_META = META_LENGTH.metaTitle;

/**
 * Titre repris en metaTitle : le titre ENTIER, ou son préfixe exact avant « : », « — » ou « – », s'il
 * fait de 38 à 45 caractères sans défaut. Sinon `null` : on ne coupe jamais (règle titre unique).
 */
export function titreEnMetaTitre(title: string): string | null {
  return extraireUniteEntiere(title);
}

/**
 * Coupe une méta-description trop longue en fin de phrase quand une phrase complète tient dans la
 * limite (la porte B11 refuse une méta coupée en cours de phrase), sinon à la limite de mot.
 */
export function couperMetaDescription(s: string, max = LIMITE_META_DESCRIPTION): string {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const brut = t.slice(0, max + 1);
  let fin = -1;
  for (const m of brut.matchAll(/[.!?…](?=\s|$)/g)) {
    if (m.index !== undefined && m.index < max) fin = m.index;
  }
  if (fin >= 100) return t.slice(0, fin + 1);
  return couperAuMot(t, max);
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
  /** Défauts du metaTitle gardé tel quel (aucun repli sans coupe n'existe) : B11 le retient. */
  readonly defautsMetaTitre: readonly DefautMetaTitre[];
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
  let metaTitle = entree.metaTitle?.trim()
    ? entree.metaTitle.trim()
    : (titreEnMetaTitre(title) ?? "");
  let metaDescription = (entree.metaDescription ?? "").trim();

  if (metaDescription.length > LIMITE_META_DESCRIPTION) {
    metaDescription = couperMetaDescription(metaDescription, LIMITE_META_DESCRIPTION);
    corrections.push("metaDescription coupée (fin de phrase ou limite de mot)");
  }
  // Seule garde de COLONNE (VarChar(70)) : un metaTitle plus long ferait échouer l'écriture. Il est déjà
  // hors règle (38-45) : B11 l'a retenu en amont, et le défaut est signalé plus bas.
  if (metaTitle.length > LIMITE_META_TITRE) {
    metaTitle = couperAuMot(metaTitle, LIMITE_META_TITRE);
    corrections.push("metaTitle coupé à la limite de la colonne (70)");
  }

  const mot = entree.motCle?.trim();
  if (mot && !keywordPresentInText(mot, metaTitle)) {
    const repli = titreEnMetaTitre(title);
    if (repli && keywordPresentInText(mot, title) && keywordPresentInText(mot, repli)) {
      metaTitle = repli;
      corrections.push(`metaTitle remplacé par le titre (mot-clé « ${mot} »)`);
    } else if (keywordPresentInText(mot, title)) {
      restes.push(
        `metaTitle sans le mot-clé « ${mot} » (aucune unité entière de ${LONGUEUR_TITRE_META.min} à ${MAX_META_TITRE_REMPLACEMENT} caractères ne le porte)`,
      );
    } else {
      restes.push(`metaTitle sans le mot-clé « ${mot} » (le titre non plus)`);
    }
  }

  if (prises.metaTitres.has(cleUnicite(metaTitle))) {
    const repli = titreEnMetaTitre(title);
    const motOk = !mot || (repli !== null && keywordPresentInText(mot, repli));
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
    const repli = couperMetaDescription(entree.directAnswer ?? "", LIMITE_META_DESCRIPTION);
    if (
      // Plancher du contrôle bloquant (`seo-avant-publication`, 120) : un repli plus court ferait
      // retenir l'article pour une méta que la publication elle-même aurait choisie.
      repli.length >= 120 &&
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

  // Aucune coupe, aucun repli inventé : les défauts du metaTitle gardé sont rendus tels quels.
  const defautsMetaTitre = verifierMetaTitre(metaTitle, { motCle: mot });
  return { title, metaTitle, metaDescription, corrections, restes, defautsMetaTitre };
}
