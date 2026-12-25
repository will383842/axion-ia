/**
 * Accès typé à la surcouche contenu-2027 (PC-D14) : thèmes, questions, « En bref ». Texte déjà résolu (prix lu de
 * `pricing.ts`). Rien ne lit la base ni `FAQ_GLOBAL` : l'ancienne page garde sa source, le nouveau corps la sienne.
 */
import { resoudre, SLUG_AI_ACT } from "./contenu-2027";
import {
  QUESTIONS_FAQ,
  THEMES_FAQ,
  type QuestionFaq2027,
  type ThemeFaq2027,
} from "./contenu-faq-2027";

export type { QuestionFaq2027, ThemeFaq2027 };

const mots = (t: string): number => (t.match(/[\p{L}\p{N}’'-]+/gu) ?? []).length;

/** Découpe en phrases (même règle que le script des maquettes). */
export function phrases(texte: string): string[] {
  return texte.trim().split(/(?<=[.!?…])\s+(?=[A-ZÀ-ÝÉÈ«“"(])/u);
}

/**
 * « En bref » d'une fiche : les premières phrases de la réponse, 30 à 45 mots (jamais coupé au milieu d'une phrase) ;
 * deux phrases au moins tant qu'elles tiennent en 62 mots (une seule phrase se cite mal, audit du 25/12/2026),
 * et `suite` : le reste de la réponse, par paragraphes, sans rien perdre ni répéter.
 */
export function decouperReponse(paragraphes: ReadonlyArray<string>): {
  court: string;
  suite: string[];
} {
  const parPara = paragraphes.map(phrases);
  const toutes = parPara.flat();
  const retenues: string[] = [];
  for (const p of toutes) {
    const total = mots([...retenues, p].join(" "));
    if (retenues.length > 0 && total > (retenues.length === 1 ? 62 : 45)) break;
    retenues.push(p);
    if (total >= 30 && retenues.length >= 2) break;
  }
  let reste = retenues.length;
  const suite: string[] = [];
  for (const ph of parPara) {
    if (reste >= ph.length) {
      reste -= ph.length;
      continue;
    }
    suite.push(ph.slice(reste).join(" "));
    reste = 0;
  }
  return { court: retenues.join(" "), suite };
}

export const enBref = (paragraphes: ReadonlyArray<string>): string =>
  decouperReponse(paragraphes).court;

/** Première phrase de la réponse (cartes de départ du hub). */
export function premierePhrase(q: QuestionFaq2027): string {
  return phrases(q.reponse[0] ?? "")[0] ?? "";
}

function resolue(q: QuestionFaq2027): QuestionFaq2027 {
  return JSON.parse(resoudre(JSON.stringify(q))) as QuestionFaq2027;
}

export const THEMES: ReadonlyArray<ThemeFaq2027> = THEMES_FAQ;
export const QUESTIONS: ReadonlyArray<QuestionFaq2027> = QUESTIONS_FAQ.map(resolue);

export const themeParSlug = (slug: string): ThemeFaq2027 | undefined =>
  THEMES.find((t) => t.slug === slug);
export const questionParId = (id: string): QuestionFaq2027 | undefined =>
  QUESTIONS.find((q) => q.id === id);
export const questionsDuTheme = (slug: string): QuestionFaq2027[] =>
  QUESTIONS.filter((q) => q.cat === slug);

/**
 * Réponse abrégée des pages thématiques (maquette 24-faq) : la première phrase de la réponse, plus la suivante si la
 * première est très courte (moins de 6 mots). La fiche porte la réponse entière.
 */
export function resumeReponse(q: QuestionFaq2027): string {
  const ph = phrases(q.reponse[0] ?? "");
  const premiere = ph[0] ?? "";
  return mots(premiere) < 6 && ph[1] ? `${premiere} ${ph[1]}` : premiere;
}

/** Texte brut d'une réponse (= texte du JSON-LD ; identique au texte visible). */
export const texteReponse = (q: QuestionFaq2027): string => q.reponse.join(" ");

/** Vrai si la fiche existe dans le corpus 2027 et n'est pas la page AI Act. */
export const estFicheCorpus = (slug: string): boolean =>
  slug !== SLUG_AI_ACT && QUESTIONS.some((q) => q.id === slug);
