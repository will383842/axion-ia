import Link from "next/link";
import { questionsRendues } from "@/components/content-gen/ArticleFaq";
import { abaisserH1 } from "@/server/content-gen/blog/transformations";
import { extraireFaqDuCorps } from "@/server/content-gen/shared/faq-from-body";
import { preparerAnalyse2027 } from "./analyse";
import type { BlocCorps2027, PreparerGabarit2027 } from "./types";

export const FEUILLE_FAQ_2027 = "blog-gabarit-faq";

/** Rang (1 = première) après lequel s'insère l'encart partenaire du milieu. */
const RANG_ENCART = 4;

// Mêmes motifs que `extraireFaqDuCorps` : on ne crée aucune question, on habille celles du corps.
const TITRE_FAQ_RE =
  /<h([23])\b[^>]*>\s*(?:<[^>]+>\s*)*(?:faq|questions?\s+fr[ée]quentes?|foire\s+aux\s+questions|questions?\s*(?:\/|-|et)\s*r[ée]ponses?)[^<]*(?:<(?!\/h\1)[^>]+>[^<]*)*<\/h\1>/i;
const QUESTION_RE =
  /<h[34]\b[^>]*>[\s\S]*?<\/h[34]>|<p\b[^>]*>\s*<strong>[^<]*\?\s*<\/strong>\s*<\/p>/gi;

/** Le titre de la FAQ reste un titre simple : les réponses qui suivent se déplient déjà une à une. */
const titrePlat = (h: string) => h.replace(/^<h2\b/i, "<h2 data-plat");

/**
 * Gabarit « Questions-réponses » : la grille « Les N questions » (liens `#q-N`) précède les
 * réponses, en `<details>` natifs (la première ouverte). Les questions et réponses sont celles
 * du corps ; aucune `FAQPage` n'est émise ici (`faqPageUnique` reste seule).
 */
export const preparerFaq2027: PreparerGabarit2027 = (entree) => {
  const { html } = entree;
  const items = extraireFaqDuCorps(html);
  const m = TITRE_FAQ_RE.exec(html);
  if (!m || items.length === 0) return preparerAnalyse2027(entree);

  const debutSection = m.index;
  const debutReste = m.index + m[0].length;
  const reste = html.slice(debutReste);
  const fin = /<h2\b/i.exec(reste);
  const section = fin ? reste.slice(0, fin.index) : reste;
  const apres = fin ? reste.slice(fin.index) : "";
  const bornes = [...section.matchAll(QUESTION_RE)];
  // Une question écartée par l'extraction ferait perdre du texte : on laisse alors l'Analyse.
  if (bornes.length !== items.length) return preparerAnalyse2027(entree);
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
      <summary data-n={i + 1}>{questions[i]}</summary>
      <div className="r" dangerouslySetInnerHTML={{ __html: reponseHtml(i) }} />
    </details>
  );
  const rang = Math.min(RANG_ENCART, n);
  const indices = Array.from({ length: n }, (_, i) => i);

  const blocs: BlocCorps2027[] = [];
  const avant = abaisserH1(html.slice(0, debutSection));
  if (avant.trim() !== "") blocs.push({ type: "html", html: avant });
  blocs.push({
    type: "noeud",
    cle: "faq-grille",
    noeud: (
      <section className="g-qs" aria-labelledby="t-qs">
        <h2 id="t-qs">{n === 1 ? "La question" : `Les ${n} questions`}</h2>
        <ol>
          {questions.map((q, i) => (
            <li key={i}>
              <a href={`#q-${i + 1}`}>{q}</a>
            </li>
          ))}
        </ol>
      </section>
    ),
  });
  blocs.push({ type: "html", html: abaisserH1(titrePlat(m[0]) + intro) });
  blocs.push({
    type: "noeud",
    cle: "faq-reponses-1",
    noeud: <div className="g-qn">{indices.slice(0, rang).map(carte)}</div>,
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
  let pointEncart: number | undefined;
  if (n > rang) {
    pointEncart = blocs.length;
    blocs.push({
      type: "noeud",
      cle: "faq-reponses-2",
      noeud: <div className="g-qn">{indices.slice(rang).map(carte)}</div>,
    });
  }
  const suite = abaisserH1(apres);
  if (suite.trim() !== "") {
    if (pointEncart === undefined) pointEncart = blocs.length;
    blocs.push({ type: "html", html: suite });
  }
  return {
    blocs,
    jsonLdEnPlus: [],
    feuille: FEUILLE_FAQ_2027,
    ...(pointEncart === undefined ? {} : { pointEncart }),
  };
};
