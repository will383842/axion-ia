/**
 * Anti-doublons des questions de FAQ entre articles publiés : une même question n'est portée que
 * par un seul article. Module PUR : la lecture en base est faite par l'appelant.
 */

import { extraireFaqDuCorps } from "../shared/faq-from-body";
import { parseFaqItems } from "../shared/faq-items";

export const TITRE_FAQ = /<h2[^>]*>\s*(?:FAQ|Questions fréquentes|Foire aux questions)/i;
/** Bornes de la liste donnée au modèle (coût en jetons). */
export const QUESTIONS_THEME_MAX = 40;
export const QUESTION_LONGUEUR_MAX = 160;

export interface QuestionPrise {
  readonly question: string;
  /** Article publié qui la porte déjà. */
  readonly slug: string;
}

/** Clé = question normalisée. */
export type QuestionsPrises = ReadonlyMap<string, QuestionPrise>;

export interface ArticleAvecFaq {
  readonly slug: string;
  readonly faqJson: unknown;
  readonly html: string;
}

const texte = (html: string): string =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&rsquo;|&#8217;|&apos;|&#39;/gi, "'")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();

/** Minuscules, sans accents, apostrophes unifiées, sans numéro ni ponctuation finale. */
export function normaliserQuestionFaq(question: string): string {
  return texte(question)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[‘’ʼ´`′]/g, "'")
    .replace(/^\d+\s*[.)]\s*/, "")
    .replace(/[\s?!.:;,…]+$/, "");
}

/** Les `<h3>` finissant par « ? » de la section FAQ du corps. */
export function questionsDeSectionFaq(html: string): string[] {
  const apres = html.split(TITRE_FAQ)[1];
  if (apres === undefined) return [];
  const section = apres.split(/<h2\b/i)[0] ?? "";
  return [...section.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/gi)]
    .map((m) => texte(m[1] ?? ""))
    .filter((q) => q.endsWith("?"));
}

/** Ajoute à `prises` les questions d'un article (`faqJson` et corps). Le premier porteur reste. */
export function indexerFaq(prises: Map<string, QuestionPrise>, article: ArticleAvecFaq): void {
  const questions = [
    ...parseFaqItems(article.faqJson).map((i) => i.question),
    ...questionsDeSectionFaq(article.html),
    ...extraireFaqDuCorps(article.html).map((i) => i.question),
  ];
  for (const question of questions) {
    const cle = normaliserQuestionFaq(question);
    if (cle && !prises.has(cle)) prises.set(cle, { question, slug: article.slug });
  }
}

/** Un motif de refus par question proposée déjà portée par un autre article. */
export function doublonsDeFaq(proposees: ReadonlyArray<string>, prises: QuestionsPrises): string[] {
  const motifs: string[] = [];
  for (const question of proposees) {
    const prise = prises.get(normaliserQuestionFaq(question));
    if (prise) {
      motifs.push(`question de FAQ « ${question} » déjà portée par l'article « ${prise.slug} »`);
    }
  }
  return motifs;
}

const MOTS_VIDES: ReadonlySet<string> = new Set([
  "avec",
  "comment",
  "dans",
  "entreprise",
  "entreprises",
  "faire",
  "faut",
  "guide",
  "notre",
  "pour",
  "pourquoi",
  "quel",
  "quelle",
  "quelles",
  "quels",
  "votre",
  "2026",
  "2027",
]);

const motsDuTheme = (s: string): Set<string> =>
  new Set(
    normaliserQuestionFaq(s)
      .split(/[^a-z0-9]+/)
      .filter((m) => m.length >= 4 && !MOTS_VIDES.has(m)),
  );

/** Questions déjà prises qui partagent des mots avec le titre, les plus proches d'abord. */
export function questionsDuTheme(titre: string, prises: QuestionsPrises): string[] {
  const theme = motsDuTheme(titre);
  return [...prises.values()]
    .map((p) => ({
      question: p.question,
      communs: [...motsDuTheme(`${p.question} ${p.slug.replace(/-/g, " ")}`)].filter((m) =>
        theme.has(m),
      ).length,
    }))
    .filter((x) => x.communs > 0)
    .sort((a, b) => b.communs - a.communs)
    .slice(0, QUESTIONS_THEME_MAX)
    .map((x) => x.question.slice(0, QUESTION_LONGUEUR_MAX));
}

/**
 * Liste donnée au modèle. D'abord, SANS filtre de thème, les questions de l'ancienne FAQ du corps
 * déjà prises ailleurs (le modèle les reprendrait, d'où un refus payant) ; puis le thème.
 */
export function questionsAEviter(titre: string, html: string, prises: QuestionsPrises): string[] {
  const anciennes = new Set(
    [...questionsDeSectionFaq(html), ...extraireFaqDuCorps(html).map((i) => i.question)].map(
      normaliserQuestionFaq,
    ),
  );
  const enTete: string[] = [];
  const reste = new Map<string, QuestionPrise>();
  for (const [cle, prise] of prises) {
    if (anciennes.has(cle)) enTete.push(prise.question.slice(0, QUESTION_LONGUEUR_MAX));
    else reste.set(cle, prise);
  }
  const place = Math.max(0, QUESTIONS_THEME_MAX - enTete.length);
  return [...enTete, ...questionsDuTheme(titre, reste).slice(0, place)];
}
