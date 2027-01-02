/**
 * Un intertitre ou une question de FAQ resté sans réponse après les réparations (module pur).
 * Critère volontairement étroit : rien, ou UNE phrase sans un seul mot de la question, sans « oui »
 * ni « non » en tête, sans nombre, liste, tableau ni lien. Au doute, la section est gardée.
 */
import { phrasesDe } from "../reparation-fond";
// Type seul : le module reste indépendant du rédacteur (souvent simulé dans les essais).
import type { ArticleRedige } from "./redacteur";
import { normaliserTitre } from "./structure-hn";

export interface QuestionSansReponse {
  readonly lieu: "h2" | "faq";
  /** Rang du H2, ou de la question dans la FAQ. */
  readonly rang: number;
  readonly question: string;
  /** La seule phrase restante ; `null` : il n'en reste aucune. */
  readonly phrase: string | null;
}

/** Mots qui ne disent pas le sujet d'une question. */
const VIDES: ReadonlySet<string> = new Set(
  "avec avant apres aussi autre cela cette chaque comment dans depuis doit elle faire faut leur leurs mais nous pour pourquoi quand quel quelle quelles quels sans sont tout toute tous toutes votre vous peut peuvent".split(
    " ",
  ),
);
const racines = (texte: string): string[] =>
  normaliserTitre(texte)
    .split(" ")
    .filter((m) => m.length >= 4 && !VIDES.has(m))
    .map((m) => m.slice(0, 5));

const REPOND_D_EMBLEE =
  /^[«"“\s]*(?:oui|non|pas|jamais|toujours|seulement|si|dès|des que)(?![\p{L}])/iu;

/** `{ phrase }` si le texte ne répond pas à la question, `null` s'il faut le garder. */
function nonReponse(question: string, html: string): { phrase: string | null } | null {
  if (/<(?:ul|ol|table|h3|h4|a)[\s>]/i.test(html)) return null;
  const restantes = phrasesDe(html.replace(/<!--[\s\S]*?-->/g, ""))
    .map(sansBalises)
    .filter((p) => /[\p{L}\p{N}]/u.test(p));
  const [seule, ...autres] = restantes;
  if (seule === undefined) return { phrase: null };
  if (autres.length > 0 || REPOND_D_EMBLEE.test(seule) || /\p{N}/u.test(seule)) return null;
  const mots = new Set(racines(question));
  if (mots.size === 0 || racines(seule).some((m) => mots.has(m))) return null;
  return { phrase: seule };
}

const sansBalises = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function decouperSections(bodyHtml: string): { avant: string; sections: string[] } {
  const [avant = "", ...sections] = bodyHtml.split(/(?=<h2[\s>])/i);
  return /^<h2[\s>]/i.test(avant)
    ? { avant: "", sections: [avant, ...sections] }
    : { avant, sections };
}

const titreDe = (section: string) =>
  sansBalises(/<h2[^>]*>([\s\S]*?)<\/h2>/i.exec(section)?.[1] ?? "");

/** Longueur du texte écrit sous cette question, pour voir si un jet antérieur en disait davantage. */
export function longueurSousQuestion(article: ArticleRedige, question: string): number {
  const section = decouperSections(article.bodyHtml).sections.find((s) => titreDe(s) === question);
  const faq = article.faq.find((f) => f.question === question);
  return sansBalises(section ?? faq?.answer ?? "").length;
}

export function questionsSansReponse(article: ArticleRedige): QuestionSansReponse[] {
  const sortie: QuestionSansReponse[] = [];
  const juger = (lieu: "h2" | "faq", rang: number, question: string, html: string) => {
    if (!question.trim().endsWith("?")) return;
    const r = nonReponse(question, html);
    if (r !== null) sortie.push({ lieu, rang, question, phrase: r.phrase });
  };
  decouperSections(article.bodyHtml).sections.forEach((s, i) =>
    juger("h2", i, titreDe(s), s.replace(/<h2[^>]*>[\s\S]*?<\/h2>/i, "")),
  );
  article.faq.forEach((f, i) => juger("faq", i, f.question, f.answer));
  return sortie;
}

/**
 * Retire les sections et les questions sans réponse tant que les minimums restent tenus. Une section
 * qui porte un apport est gardée. `gardees` : à signaler à la personne qui relit.
 */
export function retirerSansReponse(
  article: ArticleRedige,
  cas: ReadonlyArray<QuestionSansReponse>,
  min: { readonly h2Min: number; readonly faqMin: number },
): {
  article: ArticleRedige;
  sectionsRetirees: number[];
  retirees: QuestionSansReponse[];
  gardees: QuestionSansReponse[];
} {
  const { avant, sections } = decouperSections(article.bodyHtml);
  let h2 = sections.length;
  let faq = article.faq.length;
  const retirees: QuestionSansReponse[] = [];
  const gardees: QuestionSansReponse[] = [];
  for (const c of cas) {
    const possible =
      c.lieu === "h2"
        ? h2 > min.h2Min && !/<!--\/?apport/.test(sections[c.rang] ?? "")
        : faq > min.faqMin;
    if (!possible) {
      gardees.push(c);
      continue;
    }
    if (c.lieu === "h2") h2 -= 1;
    else faq -= 1;
    retirees.push(c);
  }
  const parties = (lieu: "h2" | "faq") =>
    new Set(retirees.filter((c) => c.lieu === lieu).map((c) => c.rang));
  const h2Partis = parties("h2");
  const faqParties = parties("faq");
  return {
    article:
      retirees.length === 0
        ? article
        : {
            ...article,
            bodyHtml: avant + sections.filter((_, i) => !h2Partis.has(i)).join(""),
            faq: article.faq.filter((_, i) => !faqParties.has(i)),
          },
    sectionsRetirees: [...h2Partis].sort((a, b) => a - b),
    retirees,
    gardees,
  };
}
