import Link from "next/link";
import { inversionInsecable } from "@/components/typo/inversion-insecable";
import { questionsRendues } from "@/components/content-gen/ArticleFaq";
import { texteLisible } from "@/lib/seo/gabarits-articles-jsonld";
import { abaisserH1, idUniqueDepuis } from "@/server/content-gen/blog/transformations";
import { extraireFaqDuCorps } from "@/server/content-gen/shared/faq-from-body";
import { preparerAnalyse2027 } from "./analyse";
import type {
  BlocCorps2027,
  EntreeGabarit2027,
  PreparerGabarit2027,
  SortieGabarit2027,
} from "./types";

export const FEUILLE_FAQ_2027 = "blog-gabarit-faq";

// Mêmes motifs que `extraireFaqDuCorps` : on ne crée aucune question, on habille celles du corps.
const TITRE_FAQ_RE =
  /<h([23])\b[^>]*>\s*(?:<[^>]+>\s*)*(?:faq|questions?\s+fr[ée]quentes?|foire\s+aux\s+questions|questions?\s*(?:\/|-|et)\s*r[ée]ponses?)[^<]*(?:<(?!\/h\1)[^>]+>[^<]*)*<\/h\1>/i;
const QUESTION_RE =
  /<h[34]\b[^>]*>[\s\S]*?<\/h[34]>|<p\b[^>]*>\s*<strong>[^<]*\?\s*<\/strong>\s*<\/p>/gi;

/** Le titre de la FAQ reste un titre simple : les réponses qui suivent se déplient déjà une à une. */
const titrePlat = (h: string) => h.replace(/^<h2\b/i, "<h2 data-plat");

/** Le repli par titres ou par champ FAQ n'existe qu'à partir de trois questions. */
const QUESTIONS_MIN = 3;

const grilleQuestions = (
  liens: ReadonlyArray<{ href: string; question: string }>,
): BlocCorps2027 => ({
  type: "noeud",
  cle: "faq-grille",
  noeud: (
    <section className="g-qs" aria-labelledby="t-qs">
      <h2 id="t-qs">{liens.length === 1 ? "La question" : `Les ${liens.length} questions`}</h2>
      <ol>
        {liens.map(({ href, question: q }) => (
          <li key={href}>
            <a href={href}>{inversionInsecable(q)}</a>
          </li>
        ))}
      </ol>
    </section>
  ),
});

const texteTitre = (inner: string) =>
  texteLisible(inner)
    .replace(/[\s\u00a0\u202f]+/g, " ")
    .trim();

/** Les `<h2>` écrits en questions, chacun avec son ancre (celle du corps, sinon posée ici). */
function questionsEnTitres(html: string) {
  const pris = new Set([...html.matchAll(/\sid\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1] ?? ""));
  const liens: { href: string; question: string }[] = [];
  const marque = html.replace(
    /<h2\b([^>]*)>([\s\S]*?)<\/h2>/gi,
    (tout, attrs: string, inner: string) => {
      const question = texteTitre(inner);
      if (!question.endsWith("?") || /^À vérifier/i.test(question)) return tout;
      const existant = /(?:^|\s)id\s*=\s*["']([^"']+)["']/i.exec(attrs)?.[1];
      const id = existant ?? idUniqueDepuis(question, pris);
      liens.push({ href: `#${id}`, question });
      return existant ? tout : `<h2 id="${id}"${attrs}>${inner}</h2>`;
    },
  );
  return { html: marque, liens };
}

/** Le premier titre, précédé du repère de section que pose l'Analyse. */
const RE_PREMIER_TITRE = /(?:<div class="num-section">(?:(?!<\/div>)[\s\S])*<\/div>\s*)?<h2\b/;

/** L'Analyse, avec la grille entre l'introduction et la première section : corps intact. */
function analyseAvecGrille(
  entree: EntreeGabarit2027,
  liens: ReadonlyArray<{ href: string; question: string }>,
): SortieGabarit2027 {
  const base = preparerAnalyse2027(entree);
  const [premier, ...suite] = base.blocs;
  const html = premier?.type === "html" ? premier.html : "";
  const coupe = RE_PREMIER_TITRE.exec(html)?.index ?? html.length;
  const tete: BlocCorps2027[] = [grilleQuestions(liens)];
  if (coupe > 0) tete.unshift({ type: "html", html: html.slice(0, coupe) });
  if (html.slice(coupe) !== "") tete.push({ type: "html", html: html.slice(coupe) });
  return {
    ...base,
    blocs: [...tete, ...suite],
    feuille: FEUILLE_FAQ_2027,
    ...(base.pointEncart === undefined ? {} : { pointEncart: base.pointEncart + tete.length - 1 }),
  };
}

/**
 * Corps sans titre « Questions fréquentes » : (a) les `<h2>` en questions, (b) sinon les questions
 * du champ FAQ que la page affiche, (c) sinon l'Analyse. Aucune question n'est créée.
 */
function replierFaq(entree: EntreeGabarit2027): SortieGabarit2027 {
  const titres = questionsEnTitres(abaisserH1(entree.html));
  if (titres.liens.length >= QUESTIONS_MIN)
    return analyseAvecGrille({ ...entree, html: titres.html }, titres.liens);
  const champ = entree.faqAffichee ?? [];
  if (champ.length >= QUESTIONS_MIN) {
    const liens = champ.map((question, i) => ({ href: `#faq-q-${i + 1}`, question }));
    return { ...analyseAvecGrille(entree, liens), ancresFaq: true };
  }
  return preparerAnalyse2027(entree);
}

/**
 * Gabarit « Questions-réponses » : la grille « Les N questions » (liens `#q-N`) précède les
 * réponses, en `<details>` natifs (la première ouverte). Les questions et réponses sont celles
 * du corps ; aucune `FAQPage` n'est émise ici (`faqPageUnique` reste seule).
 */
export const preparerFaq2027: PreparerGabarit2027 = (entree) => {
  const { html } = entree;
  const items = extraireFaqDuCorps(html);
  const m = TITRE_FAQ_RE.exec(html);
  if (!m || items.length === 0) return replierFaq(entree);

  const debutSection = m.index;
  const debutReste = m.index + m[0].length;
  const reste = html.slice(debutReste);
  const fin = /<h2\b/i.exec(reste);
  const section = fin ? reste.slice(0, fin.index) : reste;
  const apres = fin ? reste.slice(fin.index) : "";
  const bornes = [...section.matchAll(QUESTION_RE)];
  // Une question écartée par l'extraction ferait perdre du texte : on laisse alors l'Analyse.
  if (bornes.length !== items.length) return replierFaq(entree);
  const intro = section.slice(0, bornes[0]!.index);

  const rendues = questionsRendues(items);
  const questions = rendues.length === items.length ? rendues : items.map((i) => i.question);
  const n = questions.length;

  // Le HTML d'origine de chaque réponse (liens, listes) : `items[i].answer` est du texte aplati.
  const reponseHtml = (i: number) => {
    const b = bornes[i]!;
    const debut = (b.index ?? 0) + b[0].length;
    const fin = bornes[i + 1]?.index ?? section.length;
    return abaisserH1(section.slice(debut, fin));
  };
  const carte = (i: number) => (
    <details key={`q-${i + 1}`} id={`q-${i + 1}`} {...(i === 0 ? { open: true } : {})} data-m="">
      <summary data-n={i + 1}>{inversionInsecable(questions[i]!)}</summary>
      <div className="r" dangerouslySetInnerHTML={{ __html: reponseHtml(i) }} />
    </details>
  );

  const blocs: BlocCorps2027[] = [];
  const avant = abaisserH1(html.slice(0, debutSection));
  if (avant.trim() !== "") blocs.push({ type: "html", html: avant });
  blocs.push(grilleQuestions(questions.map((question, i) => ({ href: `#q-${i + 1}`, question }))));
  blocs.push({ type: "html", html: abaisserH1(titrePlat(m[0]) + intro) });
  blocs.push({
    type: "noeud",
    cle: "faq-reponses",
    noeud: <div className="g-qn">{Array.from({ length: n }, (_, i) => carte(i))}</div>,
  });
  blocs.push({
    type: "noeud",
    cle: "faq-encart-question",
    noeud: (
      <aside className="g-enc" aria-labelledby="t-enc">
        <b id="t-enc">Votre question n’est pas là ?</b>
        <p>Posez-la lors d’un appel avec Axion-IA.com.</p>
        <Link href="/fr/appel">Réserver un appel</Link>
      </aside>
    ),
  });
  // Jamais dans la liste : l'encart du milieu suit l'encadré. Si rien ne vient après, `corps-gabarit`
  // le retire (il toucherait la carte de fin).
  const pointEncart = blocs.length;
  const suite = abaisserH1(apres);
  if (suite.trim() !== "") {
    blocs.push({ type: "html", html: suite });
  }
  return {
    blocs,
    jsonLdEnPlus: [],
    feuille: FEUILLE_FAQ_2027,
    pointEncart,
  };
};
