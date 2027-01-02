/**
 * Un intertitre ou une question de FAQ resté sans réponse après les réparations (module pur).
 * Seule une question dont une phrase a été RETIRÉE est jugée (`noterAmputations`) : une réponse
 * courte écrite ainsi dès l'origine n'est jamais touchée. Critère volontairement étroit : rien, ou UNE
 * phrase sans un seul mot de la question, sans « oui » ni « non » en tête, sans nombre, liste, tableau
 * ni lien, et qui ne dit pas ce que la question demande (un moment pour « Quand », une cause pour
 * « Pourquoi »…). Au doute, la section est gardée.
 */
import { slugifyHeading } from "@/lib/knowledge/article-enrich";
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
  /^[«"“\s]*(?:oui|non|pas|jamais|toujours|seulement|si|dès|des que|inutile|obligatoire|rarement|parfois|souvent|chaque|à chaque|tous les|toutes les|au moins|une fois|au moindre|mieux vaut|il le faut|(?:cela|ça|tout) dépend|c['’]est)(?![\p{L}])/iu;

const MOMENT =
  /(?<![\p{L}])(?:lendemain|veille|jours?|semaines?|mois|trimestres?|années?|ans?|matin|soir|dès|avant|après|lorsqu\p{L}*|quand|aussitôt|immédiatement|tout de suite|maintenant|échéances?|début|fin|pendant|à chaque|chaque fois)(?![\p{L}])/iu;
const CAUSE =
  /(?<![\p{L}])(?:parce|car|puisqu\p{L}*|pour|afin|grâce|sinon|faute|à cause|cela évite|sans quoi)(?![\p{L}])/iu;
const QUANTITE =
  /(?<![\p{L}])(?:aucune?|rien|gratuit\p{L}*|selon|dépend\p{L}*|quelques|plusieurs|moitié|quarts?|tiers|deux|trois|quatre|cinq|six|dix|cent|mille)(?![\p{L}])/iu;

/**
 * La phrase dit-elle ce que la question demande ? « Faut-il… » n'a rien de plus à dire que ce qui est
 * déjà contrôlé ; « Comment », « Qui », « Quel »… ne se jugent pas par des mots : au doute, oui.
 */
function ditCeQueLaQuestionDemande(question: string, phrase: string): boolean {
  const q = normaliserTitre(question);
  if (/(?:^|\s)(?:quand|a quel moment)(?:\s|$)/.test(q)) return MOMENT.test(phrase);
  if (/(?:^|\s)pourquoi(?:\s|$)/.test(q)) return CAUSE.test(phrase);
  if (/(?:^|\s)combien(?:\s|$)/.test(q)) return QUANTITE.test(phrase);
  return /^(?:\S+\s){0,2}(?:comment|qui|que|quoi|quels?|quelles?|ou|lequel|laquelle)(?:\s|$)/.test(
    q,
  );
}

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
  if (ditCeQueLaQuestionDemande(question, seule)) return null;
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

const corpsDe = (section: string) => section.replace(/<h2[^>]*>[\s\S]*?<\/h2>/i, "");

const cleDe = (lieu: "h2" | "faq", question: string) => `${lieu}:${normaliserTitre(question)}`;

/** Les phrases écrites sous chaque question, sans balises ni casse. */
function phrasesParQuestion(article: ArticleRedige): Map<string, Set<string>> {
  const sortie = new Map<string, Set<string>>();
  const ajouter = (cle: string, html: string) => {
    const phrases = sortie.get(cle) ?? new Set<string>();
    for (const p of phrasesDe(html)) {
      const texte = normaliserTitre(sansBalises(p));
      if (texte !== "") phrases.add(texte);
    }
    sortie.set(cle, phrases);
  };
  for (const s of decouperSections(article.bodyHtml).sections)
    ajouter(cleDe("h2", titreDe(s)), corpsDe(s));
  for (const f of article.faq) ajouter(cleDe("faq", f.question), f.answer);
  return sortie;
}

/** Par question, les phrases que les réparations lui ont retirées. */
export type Amputations = Map<string, Set<string>>;

/** Compare avant et après une réparation mécanique : seules les sections qui ont perdu une phrase comptent. */
export function noterAmputations(
  registre: Amputations,
  avant: ArticleRedige,
  apres: ArticleRedige,
): void {
  const reste = phrasesParQuestion(apres);
  for (const [cle, phrases] of phrasesParQuestion(avant)) {
    const gardees = reste.get(cle);
    if (gardees === undefined) continue;
    for (const p of phrases) {
      if (gardees.has(p)) continue;
      registre.set(cle, (registre.get(cle) ?? new Set<string>()).add(p));
    }
  }
}

/** Reprise d'un texte mémorisé : le rang de la section suffit, l'avis « phrase retirée » le porte. */
export function noterAmputationDeSection(
  registre: Amputations,
  article: ArticleRedige,
  rang: number,
  phrase: string,
): void {
  const section = decouperSections(article.bodyHtml).sections[rang];
  if (section === undefined) return;
  const cle = cleDe("h2", titreDe(section));
  registre.set(cle, (registre.get(cle) ?? new Set<string>()).add(normaliserTitre(phrase)));
}

/** Les questions à qui une réparation a retiré une phrase, toujours absente, et qui n'ont plus de réponse. */
export function questionsVideesParRetrait(
  article: ArticleRedige,
  registre: Amputations,
): QuestionSansReponse[] {
  const actuelles = phrasesParQuestion(article);
  return questionsSansReponse(article).filter((c) => {
    const cle = cleDe(c.lieu, c.question);
    return [...(registre.get(cle) ?? [])].some((p) => !actuelles.get(cle)?.has(p));
  });
}

export function questionsSansReponse(article: ArticleRedige): QuestionSansReponse[] {
  const sortie: QuestionSansReponse[] = [];
  const juger = (lieu: "h2" | "faq", rang: number, question: string, html: string) => {
    if (!question.trim().endsWith("?")) return;
    const r = nonReponse(question, html);
    if (r !== null) sortie.push({ lieu, rang, question, phrase: r.phrase });
  };
  decouperSections(article.bodyHtml).sections.forEach((s, i) =>
    juger("h2", i, titreDe(s), corpsDe(s)),
  );
  article.faq.forEach((f, i) => juger("faq", i, f.question, f.answer));
  return sortie;
}

const idsDe = (section: string): string[] => [
  ...[...section.matchAll(/\sid\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]!),
  slugifyHeading(titreDe(section)),
];

/**
 * Les ancres vers une section retirée ne mènent plus nulle part : l'entrée de liste (sommaire écrit
 * dans le texte) part entière, ailleurs le lien part et son texte reste. Le sommaire de la page, lui,
 * est tiré des H2 au moment de l'affichage.
 */
function sansAncres(html: string, ids: ReadonlySet<string>): string {
  const visee = (href: string) => {
    try {
      return ids.has(decodeURIComponent(href));
    } catch {
      return ids.has(href);
    }
  };
  const lien = String.raw`<a\b[^>]*?\shref\s*=\s*["']#([^"']*)["'][^>]*>([\s\S]*?)<\/a>`;
  let retiree = false;
  const sansEntrees = html.replace(
    new RegExp(String.raw`<li[^>]*>\s*${lien}\s*[.;,]?\s*<\/li>`, "gi"),
    (tout, href: string) => {
      if (!visee(href)) return tout;
      retiree = true;
      return "";
    },
  );
  return (retiree ? sansEntrees.replace(/<(ul|ol)[^>]*>\s*<\/\1>/gi, "") : sansEntrees).replace(
    new RegExp(lien, "gi"),
    (tout, href: string, texte: string) => (visee(href) ? texte : tout),
  );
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
  const gardes = sections.filter((_, i) => !h2Partis.has(i));
  const idsGardes = new Set(gardes.flatMap(idsDe));
  const idsPartis = new Set(
    sections
      .filter((_, i) => h2Partis.has(i))
      .flatMap(idsDe)
      .filter((id) => !idsGardes.has(id)),
  );
  return {
    article:
      retirees.length === 0
        ? article
        : {
            ...article,
            directAnswer: sansAncres(article.directAnswer, idsPartis),
            bodyHtml: sansAncres(avant + gardes.join(""), idsPartis),
            faq: article.faq
              .filter((_, i) => !faqParties.has(i))
              .map((f) => ({ ...f, answer: sansAncres(f.answer, idsPartis) })),
          },
    sectionsRetirees: [...h2Partis].sort((a, b) => a - b),
    retirees,
    gardees,
  };
}
