/**
 * Extrait d'un corps d'article HTML le bloc FAQ DÉJÀ AFFICHÉ (audit 2026-12).
 *
 * Contexte : sur certains articles (angers, houilles-pme, 3-quick-wins) la FAQ est
 * visible dans le corps (section « Questions fréquentes » : un titre par question,
 * la réponse dessous) mais `Article.faqJson` est vide ou d'une forme non reconnue :
 * aucun `FAQPage` n'était émis. On ne CRÉE aucune question : on ne reprend que ce
 * que la page montre déjà, pour que le balisage décrive fidèlement le contenu.
 *
 * Reconnaît : un titre h2/h3 « FAQ » / « Questions fréquentes » / « Foire aux
 * questions » / « Questions réponses », puis des paires `h3|h4|<strong>` question
 * (finissant par « ? ») suivies de leur réponse (paragraphes, listes) jusqu'à la
 * question suivante ou au titre h2 suivant.
 */
import type { FaqItem } from "./faq-items";

const TITRE_FAQ_RE =
  /<h([23])\b[^>]*>\s*(?:<[^>]+>\s*)*(?:faq|questions?\s+fr[ée]quentes?|foire\s+aux\s+questions|questions?\s*(?:\/|-|et)\s*r[ée]ponses?)[^<]*(?:<(?!\/h\1)[^>]+>[^<]*)*<\/h\1>/i;

const texte = (html: string): string =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&rsquo;/g, "’")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

export function extraireFaqDuCorps(html: string | null | undefined): ReadonlyArray<FaqItem> {
  if (!html) return [];
  const m = TITRE_FAQ_RE.exec(html);
  if (!m) return [];
  let reste = html.slice(m.index + m[0].length);
  // Fin de section : prochain <h2>. Pour une FAQ en h3, les questions sont elles-mêmes
  // des h3 : borner sur `<h[2-3]` coupait la section à la première question.
  const fin = /<h2\b/i.exec(reste);
  if (fin) reste = reste.slice(0, fin.index);

  // Découpe sur les titres de question (h3/h4) ou un <p><strong>Question ?</strong></p>.
  const QUESTION_RE =
    /<h[34]\b[^>]*>([\s\S]*?)<\/h[34]>|<p\b[^>]*>\s*<strong>([^<]*\?)\s*<\/strong>\s*<\/p>/gi;
  const bornes: { q: string; debut: number; fin: number }[] = [];
  let mm: RegExpExecArray | null;
  while ((mm = QUESTION_RE.exec(reste)) !== null) {
    const q = texte(mm[1] ?? mm[2] ?? "");
    if (q.length > 0) bornes.push({ q, debut: mm.index, fin: mm.index + mm[0].length });
  }
  const out: FaqItem[] = [];
  bornes.forEach((b, i) => {
    const suite = i + 1 < bornes.length ? bornes[i + 1]!.debut : reste.length;
    const reponseHtml = reste.slice(b.fin, suite);
    const answer = texte(reponseHtml);
    const question = b.q.replace(/^\d+[.)]\s*/, "");
    if (question.endsWith("?") && answer.length >= 20) out.push({ question, answer });
  });
  return out;
}

const norm = (q: string): string =>
  q
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Vrai si la FAQ de `faqJson` est déjà visible dans le corps (mêmes questions) :
 * la rendre aussi via `ArticleFaq` l'afficherait deux fois à l'écran.
 */
export function faqDejaDansLeCorps(
  items: ReadonlyArray<FaqItem>,
  html: string | null | undefined,
): boolean {
  if (items.length === 0) return false;
  const corps = new Set(extraireFaqDuCorps(html).map((i) => norm(i.question)));
  if (corps.size === 0) return false;
  const communes = items.filter((i) => corps.has(norm(i.question))).length;
  return communes * 2 >= items.length;
}

/**
 * Questions de `faqJson` ABSENTES du corps : quand la FAQ du corps recouvre déjà la
 * majorité de `faqJson`, `ArticleFaq` n'affiche que celles-ci au lieu de tout masquer.
 */
export function questionsAbsentesDuCorps<T extends FaqItem>(
  items: ReadonlyArray<T>,
  html: string | null | undefined,
): T[] {
  const corps = new Set(extraireFaqDuCorps(html).map((i) => norm(i.question)));
  return items.filter((i) => !corps.has(norm(i.question)));
}
