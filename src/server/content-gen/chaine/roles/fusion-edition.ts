/**
 * Fusion de l'édition de forme : le texte corrigé par l'éditeur est gardé MORCEAU PAR MORCEAU
 * (réponse directe, texte avant le premier H2, chaque section H2, chaque réponse de FAQ), et non
 * rejeté en entier au premier écart. Un morceau refusé descend au bloc `<p>` / `<li>` si les blocs
 * s'apparient sans ambiguïté, sinon le texte d'origine reste. Les contrôles sont ceux de l'éditeur
 * (chiffres, liens, marque, problèmes nouveaux). Titres H2, questions de FAQ, tableaux, blocs
 * d'exemple et phrases d'offre sont toujours ceux d'origine. Module PUR.
 */

import { hrefInterdit, hrefsDe, verifierReglesMarque, type Correction } from "./commun";
import { marquerBlocsExemple } from "./chiffres-admis";
import { nombresDe } from "./nombres";
import { estOffre, phrases } from "./phrases-verifiables";
import {
  analyserArticle,
  decouperSections,
  sansBalises,
  segmenter,
  type ArticleRedige,
  type EntreeRedaction,
} from "./redacteur";
import { normaliserTitre } from "./structure-hn";

export type MotifRejetEdition =
  | "chiffres_modifies"
  | "faq_modifiee"
  | "liens_modifies"
  | "regle_de_marque"
  | "probleme_introduit";

export interface RejetPartiel {
  readonly section: Correction["section"];
  readonly motif: MotifRejetEdition;
}

export type EntreeFusion = EntreeRedaction & {
  /** Nuances transmises à l'éditeur : la phrase visée peut être supprimée, nombre compris. */
  readonly nuances?: ReadonlyArray<Correction>;
};

export interface ResultatFusion {
  readonly article: ArticleRedige;
  readonly rejets: ReadonlyArray<RejetPartiel>;
  /** Rejet de TOUT le texte corrigé : l'article rendu est alors celui d'origine. */
  readonly motifRejet: MotifRejetEdition | null;
}

// ── Contrôles de l'éditeur ─────────────────────────────────────────────────────────────────────

const cles = (t: string) =>
  nombresDe(t)
    .map((n) => n.cle)
    .sort();

/** Phrases visées par une nuance et absentes du texte proposé : supprimées par l'éditeur. */
function supprimees(e: EntreeFusion, avant: string, apres: string): string[] {
  const visees = (e.nuances ?? [])
    .flatMap((c) => phrases(c.verification?.affirmation ?? ""))
    .map(normaliserTitre)
    .filter(Boolean);
  if (visees.length === 0) return [];
  const reste = ` ${normaliserTitre(sansBalises(apres))} `;
  return phrases(sansBalises(avant)).filter((p) => {
    const cle = normaliserTitre(p);
    return visees.some((v) => ` ${cle} `.includes(` ${v} `)) && !reste.includes(` ${cle} `);
  });
}

/** Mêmes nombres ; seule la suppression d'une phrase visée par une nuance en retire. */
function memesNombres(e: EntreeFusion, avant: string, apres: string): boolean {
  const attendus = cles(sansBalises(avant));
  const lus = JSON.stringify(cles(sansBalises(apres)));
  if (JSON.stringify(attendus) === lus) return true;
  for (const n of supprimees(e, avant, apres).flatMap(cles)) {
    const i = attendus.indexOf(n);
    if (i >= 0) attendus.splice(i, 1);
  }
  return JSON.stringify(attendus) === lus;
}

function liensConformes(
  avant: string,
  apres: string,
  internesPermis: ReadonlyArray<string>,
): boolean {
  const ext = (h: string) =>
    hrefsDe(h)
      .filter((u) => /^https?:/i.test(u))
      .sort()
      .join("|");
  if (ext(avant) !== ext(apres)) return false;
  const interne = (h: string) => hrefsDe(h).filter((u) => !/^https?:/i.test(u));
  const anciens = new Set(interne(avant));
  return interne(apres).every(
    (u) => !hrefInterdit(u) && (anciens.has(u) || internesPermis.includes(u)),
  );
}

function marqueIntroduite(e: EntreeFusion, avant: string, apres: string): boolean {
  const sources = e.faits.map((f) => f.url);
  const deja = new Set(verifierReglesMarque(avant, sources));
  return verifierReglesMarque(apres, sources).some((m) => !deja.has(m));
}

const cleProbleme = (c: Correction) => `${c.probleme}|${c.section}`;

function problemeIntroduit(e: EntreeFusion, avant: ArticleRedige, apres: ArticleRedige): boolean {
  const deja = new Set(analyserArticle(e, avant).map(cleProbleme));
  return analyserArticle(e, apres).some(
    (c) => !deja.has(cleProbleme(c)) && c.probleme !== "longueur_hors_fourchette",
  );
}

// ── Découpage ──────────────────────────────────────────────────────────────────────────────────

interface Bloc {
  readonly tag: string;
  readonly html: string;
}
interface Decoupe {
  /** Ce qui entoure les blocs (`glue[i]` précède `blocs[i]`) : listes, commentaires, blancs. */
  readonly glue: string[];
  readonly blocs: Bloc[];
}

const BLOC = /<(p|li|h[1-6]|table)(?=[\s>])[^>]*>[\s\S]*?<\/\1>/gi;

function decouper(html: string): Decoupe {
  const glue: string[] = [];
  const blocs: Bloc[] = [];
  let fin = 0;
  for (const m of html.matchAll(BLOC)) {
    glue.push(html.slice(fin, m.index));
    blocs.push({ tag: m[1]!.toLowerCase(), html: m[0] });
    fin = (m.index ?? 0) + m[0].length;
  }
  glue.push(html.slice(fin));
  return { glue, blocs };
}

const recoller = (glue: ReadonlyArray<string>, blocs: ReadonlyArray<Bloc>) =>
  glue.map((g, i) => g + (blocs[i]?.html ?? "")).join("");

const motsDe = (h: string) =>
  new Set(
    normaliserTitre(sansBalises(h))
      .split(/[\s-]+/)
      .filter((m) => m.length >= 3),
  );

function ressemblance(a: string, b: string): number {
  if (a === b) return 1;
  const x = motsDe(a);
  const y = motsDe(b);
  const communs = [...x].filter((m) => y.has(m)).length;
  const union = x.size + y.size - communs;
  return union === 0 ? 0 : communs / union;
}

const serre = (g: string) => g.replace(/\s+/g, "");

/** Les blocs s'apparient rang à rang sans ambiguïté : même structure, aucun bloc déplacé. */
function appariables(a: Decoupe, b: Decoupe): boolean {
  if (a.blocs.length === 0 || a.blocs.length !== b.blocs.length) return false;
  if (a.blocs.some((x, i) => x.tag !== b.blocs[i]!.tag)) return false;
  if (a.glue.some((g, i) => serre(g) !== serre(b.glue[i]!))) return false;
  return b.blocs.every((y, i) => {
    const mienne = ressemblance(a.blocs[i]!.html, y.html);
    return a.blocs.every((x, j) => j === i || ressemblance(x.html, y.html) <= mienne);
  });
}

const porteUneOffre = (h: string) => phrases(sansBalises(h)).some(estOffre);

/** Blocs d'exemple d'un morceau (HTML exact de chaque bloc). */
function blocsExemple(e: EntreeFusion, html: string): Set<string> {
  const segments = segmenter(html);
  const hypotheses = marquerBlocsExemple(
    segments,
    e.faits.map((f) => f.editeur),
  );
  const exemples = new Set<string>();
  segments.forEach((seg, k) => {
    if (hypotheses[k] !== true) return;
    for (const b of decouper(seg).blocs) exemples.add(b.html);
  });
  return exemples;
}

const MARQUEURS = /<!--(?:apport:[A-D]|\/apport)-->/g;
const marqueursDe = (h: string) => (h.match(MARQUEURS) ?? []).join("");

// ── Fusion d'un morceau ────────────────────────────────────────────────────────────────────────

/** Motif de refus d'un morceau proposé ; `null` : il est admis. */
type Controle = (candidat: string) => MotifRejetEdition | null;

function fusionnerMorceau(
  e: EntreeFusion,
  origine: string,
  propose: string,
  controler: Controle,
): { html: string; motifs: MotifRejetEdition[] } {
  if (propose === origine) return { html: origine, motifs: [] };
  const refuse = (motif: MotifRejetEdition) => ({ html: origine, motifs: [motif] });
  if (marqueursDe(origine) !== marqueursDe(propose)) return refuse("probleme_introduit");

  const a = decouper(origine);
  const b = decouper(propose);
  const exemples = blocsExemple(e, origine);
  const toujoursDOrigine = (x: Bloc) =>
    x.tag === "h2" || x.tag === "table" || exemples.has(x.html) || porteUneOffre(x.html);
  const motifs: MotifRejetEdition[] = [];
  const paires = appariables(a, b);
  let candidat = propose;
  if (a.blocs.length === 0 && b.blocs.length === 0) {
    // Texte sans balise de bloc (réponse directe, réponse de FAQ) : un seul bloc.
    if (porteUneOffre(origine)) return refuse("probleme_introduit");
  } else if (paires) {
    const blocs = b.blocs.map((y, i) => {
      const x = a.blocs[i]!;
      if (!toujoursDOrigine(x)) return y;
      // Un titre reformulé n'est pas un refus : le titre d'origine est repris sans bruit.
      if (x.tag !== "h2" && x.html !== y.html) motifs.push("probleme_introduit");
      return x;
    });
    candidat = recoller(b.glue, blocs);
  } else {
    const intacts = a.blocs.filter((x) => x.tag !== "h2" && toujoursDOrigine(x));
    const tables = (d: Decoupe) => d.blocs.filter((x) => x.tag === "table").length;
    if (intacts.some((x) => !propose.includes(x.html)) || tables(a) !== tables(b)) {
      return refuse("probleme_introduit");
    }
    const titre = a.blocs.find((x) => x.tag === "h2")?.html;
    if (titre !== undefined) candidat = propose.replace(/<h2[^>]*>[\s\S]*?<\/h2>/i, () => titre);
  }

  const motif = controler(candidat);
  if (motif === null) return { html: candidat, motifs };
  motifs.push(motif);
  if (!paires) return { html: origine, motifs };
  let blocs = [...a.blocs];
  for (const [i, y] of b.blocs.entries()) {
    const x = a.blocs[i]!;
    if (x.html === y.html || toujoursDOrigine(x) || (x.tag !== "p" && x.tag !== "li")) continue;
    const essai = blocs.map((z, j) => (j === i ? y : z));
    if (controler(recoller(a.glue, essai)) === null) blocs = essai;
  }
  return { html: recoller(a.glue, blocs), motifs };
}

// ── Article entier ─────────────────────────────────────────────────────────────────────────────

/** Morceaux d'un article, dans l'ordre : réponse directe, avant le premier H2, H2, réponses de FAQ. */
interface Morceau {
  readonly section: Correction["section"];
  readonly html: string;
}

function morceauxDe(a: ArticleRedige): Morceau[] {
  const { avant, sections } = decouperSections(a.bodyHtml);
  return [
    { section: "directAnswer", html: a.directAnswer },
    { section: "global", html: avant },
    ...sections.map((html, i) => ({ section: i, html })),
    ...a.faq.map((f) => ({ section: "faq" as const, html: f.answer })),
  ];
}

/** Remonte un article depuis ses morceaux ; les questions de FAQ sont celles de `modele`. */
function remonter(modele: ArticleRedige, htmls: ReadonlyArray<string>): ArticleRedige {
  const corps = htmls.length - modele.faq.length;
  return {
    ...modele,
    directAnswer: htmls[0]!,
    bodyHtml: htmls.slice(1, corps).join(""),
    faq: modele.faq.map((f, i) => ({ question: f.question, answer: htmls[corps + i]! })),
  };
}

const h2De = (html: string) =>
  normaliserTitre(sansBalises(/<h2[^>]*>([\s\S]*?)<\/h2>/i.exec(html)?.[1] ?? ""));

const reponses = (a: ArticleRedige) =>
  `${a.directAnswer}\n${a.bodyHtml}\n${a.faq.map((f) => f.answer).join("\n")}`;
const toutLeTexte = (a: ArticleRedige) =>
  `${a.directAnswer}\n${a.bodyHtml}\n${a.faq.map((f) => `${f.question} ${f.answer}`).join("\n")}`;

/** Contrôles sur l'article entier : le premier qui échoue donne le motif. */
function controleGlobal(
  e: EntreeFusion,
  avant: ArticleRedige,
  apres: ArticleRedige,
): MotifRejetEdition | null {
  const x = morceauxDe(avant);
  const y = morceauxDe(apres);
  const questions = (a: ArticleRedige) =>
    JSON.stringify(a.faq.map((f) => normaliserTitre(f.question)));
  if (x.length !== y.length || x.some((m, i) => !memesNombres(e, m.html, y[i]!.html))) {
    return "chiffres_modifies";
  }
  if (questions(avant) !== questions(apres)) return "faq_modifiee";
  if (!liensConformes(reponses(avant), reponses(apres), e.structure.liensInternes)) {
    return "liens_modifies";
  }
  if (marqueIntroduite(e, toutLeTexte(avant), toutLeTexte(apres))) return "regle_de_marque";
  if (problemeIntroduit(e, avant, apres)) return "probleme_introduit";
  return null;
}

export function fusionnerEdition(
  avant: ArticleRedige,
  apres: ArticleRedige,
  e: EntreeFusion,
): ResultatFusion {
  const origines = morceauxDe(avant);
  const proposes = morceauxDe(apres);
  const sectionsDe = (a: ArticleRedige) => decouperSections(a.bodyHtml).sections.length;
  // Un H2 ou une question en plus ou en moins : rien ne s'apparie, tout le texte est refusé.
  if (sectionsDe(avant) !== sectionsDe(apres) || avant.faq.length !== apres.faq.length) {
    return {
      article: avant,
      rejets: [],
      motifRejet: controleGlobal(e, avant, apres) ?? "probleme_introduit",
    };
  }
  const rejets: RejetPartiel[] = [];
  const noter = (section: Correction["section"], motif: MotifRejetEdition) => {
    if (!rejets.some((r) => r.section === section && r.motif === motif)) {
      rejets.push({ section, motif });
    }
  };
  avant.faq.forEach((f, i) => {
    if (normaliserTitre(f.question) !== normaliserTitre(apres.faq[i]!.question)) {
      noter("faq", "faq_modifiee");
    }
  });
  const titres = origines.map((m) => h2De(m.html));
  const questions = avant.faq.map((f) => normaliserTitre(f.question));
  const premiereFaq = origines.length - avant.faq.length;

  const retenus = origines.map((origine, k) => {
    const propose = proposes[k]!.html;
    // Morceau déplacé : son titre (ou sa question) est celui d'un autre rang.
    const titre = typeof origine.section === "number" ? h2De(propose) : "";
    const question =
      origine.section === "faq" ? normaliserTitre(apres.faq[k - premiereFaq]!.question) : "";
    if (
      (titre !== "" && titre !== titres[k] && titres.includes(titre)) ||
      (question !== "" && question !== questions[k - premiereFaq] && questions.includes(question))
    ) {
      noter(origine.section, "probleme_introduit");
      return origine.html;
    }
    const controler: Controle = (candidat) => {
      if (!memesNombres(e, origine.html, candidat)) return "chiffres_modifies";
      if (!liensConformes(origine.html, candidat, e.structure.liensInternes)) {
        return "liens_modifies";
      }
      if (marqueIntroduite(e, origine.html, candidat)) return "regle_de_marque";
      const essai = remonter(
        avant,
        origines.map((m, j) => (j === k ? candidat : m.html)),
      );
      return problemeIntroduit(e, avant, essai) ? "probleme_introduit" : null;
    };
    const r = fusionnerMorceau(e, origine.html, propose, controler);
    for (const motif of r.motifs) noter(origine.section, motif);
    return r.html;
  });

  const article: ArticleRedige = {
    ...remonter(avant, retenus),
    h1DansSortieBrute: apres.h1DansSortieBrute,
  };
  // Les contrôles sont rejoués sur le résultat : des morceaux admis un à un peuvent se cumuler.
  const global = controleGlobal(e, avant, article);
  if (global !== null) return { article: avant, rejets, motifRejet: global };
  return { article, rejets, motifRejet: null };
}

// ── Retour au texte d'origine, bloc par bloc (après la dernière vérification) ──────────────────

/**
 * Rétablit, dans `apres`, le bloc d'origine de chaque phrase donnée. Une phrase dont le bloc ne
 * s'apparie pas sans ambiguïté reste en place. `retablis` : texte des blocs d'origine revenus.
 */
export function retablirBlocs(
  avant: ArticleRedige,
  apres: ArticleRedige,
  douteuses: ReadonlyArray<string>,
): { article: ArticleRedige; retablies: string[]; retablis: string[] } {
  const rien = { article: apres, retablies: [], retablis: [] };
  if (douteuses.length === 0) return rien;
  const origines = morceauxDe(avant);
  const courants = morceauxDe(apres);
  if (origines.length !== courants.length || avant.faq.length !== apres.faq.length) return rien;
  const htmls = courants.map((m) => m.html);
  const retablies: string[] = [];
  const retablis: string[] = [];
  const contient = (html: string, phrase: string) =>
    ` ${normaliserTitre(sansBalises(html))} `.includes(` ${normaliserTitre(phrase)} `);
  for (const phrase of douteuses) {
    const k = htmls.findIndex((h) => contient(h, phrase));
    if (k < 0) {
      // Déjà partie avec un bloc rétabli pour une autre phrase.
      if (retablis.length > 0) retablies.push(phrase);
      continue;
    }
    const a = decouper(origines[k]!.html);
    const b = decouper(htmls[k]!);
    if (a.blocs.length === 0 && b.blocs.length === 0) {
      htmls[k] = origines[k]!.html;
      retablis.push(sansBalises(origines[k]!.html));
    } else {
      const i = b.blocs.findIndex((x) => contient(x.html, phrase));
      if (i < 0 || !appariables(a, b) || contient(a.blocs[i]!.html, phrase)) continue;
      const blocs = b.blocs.map((x, j) => (j === i ? a.blocs[i]! : x));
      htmls[k] = recoller(b.glue, blocs);
      retablis.push(sansBalises(a.blocs[i]!.html));
    }
    retablies.push(phrase);
  }
  if (retablies.length === 0) return rien;
  return { article: remonter(apres, htmls), retablies, retablis };
}

/** La phrase est dans une ligne d'un tableau d'hypothèses : jamais retirée. */
export function dansTableauDHypotheses(a: ArticleRedige, phrase: string): boolean {
  const cherche = ` ${normaliserTitre(phrase)} `;
  const { sections, avant } = decouperSections(a.bodyHtml);
  return [avant, ...sections].some((zone) =>
    [...zone.matchAll(/<table(?=[\s>])[\s\S]*?<\/table>/gi)].some((m) => {
      const avantTable = zone.slice(0, m.index);
      return (
        ` ${normaliserTitre(sansBalises(m[0]))} `.includes(cherche) &&
        /hypoth[eè]se/i.test(`${m[0]} ${avantTable}`)
      );
    }),
  );
}
