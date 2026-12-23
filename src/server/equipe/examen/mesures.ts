/**
 * Mesures d'une page (code pur, aucun accès base, aucun réseau) et constats qu'on en tire sans modèle.
 * Un constat = un code de la liste fermée de l'examen + la section concernée (`null` : toute la page).
 */
import {
  FAQ_REPONSE_MAX_MOTS,
  FAQ_REPONSE_MIN_CARACTERES,
  META_MAX,
  MOTS_PARAGRAPHE_MAX,
  MOTS_PHRASE_MAX,
  PRESENTATION_MIN_CARACTERES,
  REPONSE_COURTE_MAX_MOTS,
  REPONSE_COURTE_MIN_MOTS,
  TITRE_MAX,
} from "./bornes";

export function compterMots(texte: string): number {
  return texte.trim() === "" ? 0 : texte.trim().split(/\s+/).length;
}

/** Paragraphes séparés par une ligne vide. */
export function decouperParagraphes(texte: string): string[] {
  return texte
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter((p) => p !== "");
}

/** Phrases terminées par . ! ? ou … suivi d'un espace ou d'un saut de ligne. */
export function decouperPhrases(texte: string): string[] {
  return texte
    .split(/(?<=[.!?…])\s+/)
    .map((p) => p.trim())
    .filter((p) => p !== "");
}

export interface MesuresSection {
  readonly caracteres: number;
  readonly mots: number;
  readonly motsParParagraphe: readonly number[];
  readonly motsParPhrase: readonly number[];
}

export function mesurerSection(texte: string): MesuresSection {
  return {
    caracteres: texte.length,
    mots: compterMots(texte),
    motsParParagraphe: decouperParagraphes(texte).map(compterMots),
    motsParPhrase: decouperPhrases(texte).map(compterMots),
  };
}

export interface TitreHn {
  readonly niveau: number;
  readonly texte: string;
}

export interface EntreeMesures {
  /** Textes de la personne, par identifiant de question. */
  readonly sections: Readonly<Record<string, string>>;
  readonly titre: string;
  readonly meta: string;
  readonly h1: string;
  readonly titres: readonly TitreHn[];
  /** Réponses de FAQ d'origine « personne », dans l'ordre. */
  readonly reponsesFaq: readonly string[];
}

export interface MesuresPage {
  readonly sections: Readonly<Record<string, MesuresSection>>;
  readonly longueurTitre: number;
  readonly longueurMeta: number;
  readonly nombreH1: number;
  readonly sautsHn: number;
  readonly niveauHnTropProfond: boolean;
  /** Mots écrits par la personne (somme de ses sections). */
  readonly motsPersonne: number;
  readonly motsReponseCourte: number | null;
  readonly motsParReponseFaq: readonly number[];
}

export function mesurerPage(e: EntreeMesures & { reponseCourte?: string }): MesuresPage {
  const sections: Record<string, MesuresSection> = {};
  let motsPersonne = 0;
  for (const [id, t] of Object.entries(e.sections)) {
    sections[id] = mesurerSection(t);
    motsPersonne += sections[id]!.mots;
  }
  let sauts = 0;
  let precedent = 0;
  for (const t of e.titres) {
    if (precedent !== 0 && t.niveau > precedent + 1) sauts += 1;
    precedent = t.niveau;
  }
  return {
    sections,
    longueurTitre: e.titre.length,
    longueurMeta: e.meta.length,
    nombreH1: e.titres.filter((t) => t.niveau === 1).length,
    sautsHn: sauts,
    niveauHnTropProfond: e.titres.some((t) => t.niveau >= 6),
    motsPersonne,
    motsReponseCourte: e.reponseCourte === undefined ? null : compterMots(e.reponseCourte),
    motsParReponseFaq: e.reponsesFaq.map(compterMots),
  };
}

export interface Constat {
  readonly code: string;
  /** Identifiant de la question concernée ; `null` : la page entière. */
  readonly section: string | null;
}

/**
 * Les constats qui ne demandent aucun modèle : longueurs, structure des titres, paragraphes et phrases trop longs.
 * Les codes sont ceux des tableaux SEO et GEO de l'examen (moitié « code »).
 */
export function constatsDeMesures(
  e: EntreeMesures & { reponseCourte?: string },
  m: MesuresPage = mesurerPage(e),
): Constat[] {
  const c: Constat[] = [];
  if (m.longueurTitre > TITRE_MAX) c.push({ code: "seo_titre_long", section: null });
  if (m.longueurMeta > META_MAX) c.push({ code: "seo_meta_longue", section: null });
  if (m.nombreH1 !== 1 || e.titres.find((t) => t.niveau === 1)?.texte !== e.h1) {
    c.push({ code: "seo_h1", section: null });
  }
  if (m.sautsHn > 0 || m.niveauHnTropProfond) c.push({ code: "seo_saut_hn", section: null });
  for (const [id, s] of Object.entries(m.sections)) {
    if (s.motsParParagraphe.some((n) => n > MOTS_PARAGRAPHE_MAX)) {
      c.push({ code: "seo_paragraphe_long", section: id });
    }
    if (s.motsParPhrase.some((n) => n > MOTS_PHRASE_MAX)) {
      c.push({ code: "seo_phrase_longue", section: id });
    }
  }
  const pres = m.sections["presentation"];
  if (pres && pres.caracteres < PRESENTATION_MIN_CARACTERES) {
    c.push({ code: "seo_section_maigre", section: "presentation" });
  }
  if (
    m.motsReponseCourte !== null &&
    (m.motsReponseCourte < REPONSE_COURTE_MIN_MOTS || m.motsReponseCourte > REPONSE_COURTE_MAX_MOTS)
  ) {
    c.push({ code: "geo_reponse_courte", section: null });
  }
  if (m.motsParReponseFaq.some((n) => n > FAQ_REPONSE_MAX_MOTS)) {
    c.push({ code: "geo_reponse_faq_longue", section: null });
  }
  if (e.reponsesFaq.some((r) => r.trim().length < FAQ_REPONSE_MIN_CARACTERES)) {
    c.push({ code: "geo_reponse_faq_courte", section: null });
  }
  return c;
}
