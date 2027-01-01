/**
 * Fusion de l'édition de forme : le texte corrigé par l'éditeur est gardé MORCEAU PAR MORCEAU
 * (réponse directe, texte avant le premier H2, chaque section H2, chaque réponse de FAQ), et non
 * rejeté en entier au premier écart. Un morceau refusé descend au bloc `<p>` / `<li>` si les blocs
 * s'apparient sans ambiguïté, sinon le texte d'origine reste. Les contrôles sont ceux de l'éditeur
 * (chiffres, liens, marque, problèmes nouveaux). Titres H2, questions de FAQ, tableaux, blocs
 * d'exemple et phrases d'offre sont toujours ceux d'origine. Module PUR.
 */

import { extraireApports } from "../../porte-qualite/apports";
import { hrefInterdit, hrefsDe, verifierReglesMarque, type Correction } from "./commun";
import { marquerBlocsExemple } from "./chiffres-admis";
import { nombresDe } from "./nombres";
import { masquerNormes } from "./noms-de-normes";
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
  /** Avis de l'expert : un avis de calcul ouvre l'exemple fictif de sa section. */
  readonly avis?: ReadonlyArray<Correction>;
  /** Phrases déjà corrigées sur la source : elles restent mot pour mot. */
  readonly figees?: ReadonlyArray<string>;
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

/**
 * Une année écrite d'un seul tenant et qui ne compte rien : « 2 000 pièces », « 2000 références »
 * sont des quantités. Tout pluriel qui suit, hors mot-outil, en fait une quantité.
 */
const UNE_ANNEE =
  /(?<![\p{N}.,])(?:19|20)\d{2}(?![\p{N}]|[.,]\p{N}|\s*(?:pi[èe]ces?|unit[ée]s?|euros?|heures?|jours?|salari|personnes?|clients?|entreprises?|exemplaires?|lots?|kg|km)(?!\p{Ll})|\s+(?!(?:les|des|ses|ces|nos|vos|mes|tes|leurs|nous|vous|ils|elles|aux|plus|mais|dans|sans|sous|après|depuis|puis|alors|très|toutes|tous|plusieurs|certains|certaines)(?!\p{L}))\p{Ll}+[sx](?!\p{L}))/gu;

/** Les années de `texte`, hors noms de normes (« ISO 9001:2026 »). */
const anneesLibres = (texte: string): string[] =>
  masquerNormes(texte).normalize("NFKC").match(UNE_ANNEE) ?? [];

/** Numéros des noms de normes : ils ne partent pas avec une année. */
function numerosDeNormes(texte: string): string[] {
  const reste = cles(masquerNormes(texte));
  return cles(texte).filter((n) => {
    const i = reste.indexOf(n);
    if (i >= 0) reste.splice(i, 1);
    return i < 0;
  });
}

/** `a` moins `b`, avec les doublons. */
function difference(a: ReadonlyArray<string>, b: ReadonlyArray<string>): string[] {
  const reste = [...b];
  return a.filter((x) => {
    const i = reste.indexOf(x);
    if (i >= 0) reste.splice(i, 1);
    return i < 0;
  });
}

/**
 * Rien d'ajouté, et il ne manque que des années prises dans des phrases visées par une remarque. Une
 * phrase non visée qui porte la même année doit être restée telle quelle.
 */
function seulesAnneesVisees(e: EntreeFusion, avant: string, apres: string): boolean {
  const x = sansBalises(avant);
  const y = sansBalises(apres);
  const manquants = difference(cles(x), cles(y));
  if (manquants.length === 0 || difference(cles(y), cles(x)).length > 0) return false;
  if (difference(numerosDeNormes(x), numerosDeNormes(y)).length > 0) return false;
  const visees = (e.nuances ?? [])
    .flatMap((c) => phrases(c.verification?.affirmation ?? ""))
    .map(normaliserTitre)
    .filter(Boolean);
  const estVisee = (p: string) => visees.some((v) => ` ${normaliserTitre(p)} `.includes(` ${v} `));
  const toutes = phrases(x);
  const reste = ` ${normaliserTitre(y)} `;
  // Deux années qui datent des chiffres (« 12 % en 2022 à 18 % en 2024 ») : aucune ne part seule.
  const compare = (p: string) =>
    anneesLibres(p).length > 1 && nombresDe(masquerNormes(p)).some((n) => !n.annee);
  if (
    toutes.some(
      (p) =>
        compare(p) &&
        anneesLibres(p).some((a) => manquants.includes(a)) &&
        !reste.includes(` ${normaliserTitre(p)} `),
    )
  )
    return false;
  if (
    toutes.some(
      (p) =>
        !estVisee(p) &&
        anneesLibres(p).some((a) => manquants.includes(a)) &&
        !reste.includes(` ${normaliserTitre(p)} `),
    )
  )
    return false;
  return difference(manquants, toutes.filter(estVisee).flatMap(anneesLibres)).length === 0;
}

/** Mêmes nombres ; une phrase visée par une nuance en retire si elle part, ou seulement une année. */
function memesNombres(e: EntreeFusion, avant: string, apres: string): boolean {
  const attendus = cles(sansBalises(avant));
  const lus = JSON.stringify(cles(sansBalises(apres)));
  if (JSON.stringify(attendus) === lus) return true;
  if (seulesAnneesVisees(e, avant, apres)) return true;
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

/** Problèmes connus d'avant l'édition : à calculer UNE fois, l'analyse est longue. */
const problemesDe = (e: EntreeFusion, a: ArticleRedige) =>
  new Set(analyserArticle(e, a).map(cleProbleme));

function problemeIntroduit(
  e: EntreeFusion,
  deja: ReadonlySet<string>,
  apres: ArticleRedige,
): boolean {
  return analyserArticle(e, apres).some(
    (c) => !deja.has(cleProbleme(c)) && c.probleme !== "longueur_hors_fourchette",
  );
}

// ── Exemple fictif dont l'expert demande de corriger le calcul ────────────────────────────────

const AVIS_DE_CALCUL =
  /calcul|hypoth[eè]se|arrondi|co[uû]t|amortiss|taux de rebut|pi[eè]ces produites|premi[eè]re ann[eé]e|ann[eé]es suivantes/i;
const EXEMPLE_FICTIF = /non tir[ée]e? d['’]un (?:cas )?client|(?<![\p{L}])fictif|exemple type/iu;
const LIEN_EXTERNE = /href\s*=\s*['"]https?:/i;

/**
 * Sections dont le calcul peut être refait : un avis de calcul de l'expert (la section, ou
 * « global ») et un exemple annoncé fictif. Les chiffres hors de l'exemple et ceux du dossier
 * restent intouchables.
 */
export function sectionsDeCalcul(
  avis: ReadonlyArray<Correction> | undefined,
  article: ArticleRedige,
): ReadonlySet<number> {
  const calculs = (avis ?? []).filter((c) => AVIS_DE_CALCUL.test(`${c.probleme} ${c.attendu}`));
  return new Set(
    decouperSections(article.bodyHtml).sections.flatMap((html, i) =>
      calculs.some((c) => c.section === i || c.section === "global") &&
      EXEMPLE_FICTIF.test(sansBalises(html))
        ? [i]
        : [],
    ),
  );
}

/** Nombres écrits hors de l'exemple (ou à côté d'un lien de source). */
function horsExemple(e: EntreeFusion, html: string): string[] {
  const segments = segmenter(html);
  const exemple = marquerBlocsExemple(
    segments,
    e.faits.map((f) => f.editeur),
  );
  return segments
    .flatMap((seg, k) =>
      exemple[k] !== true || LIEN_EXTERNE.test(seg) ? cles(sansBalises(seg)) : [],
    )
    .sort();
}

/** Calcul refait : rien ne bouge hors de l'exemple, et aucun chiffre du dossier ne disparaît. */
function calculAdmis(e: EntreeFusion, avant: string, apres: string): boolean {
  if (JSON.stringify(horsExemple(e, avant)) !== JSON.stringify(horsExemple(e, apres))) return false;
  const sources = new Set(e.faits.flatMap((f) => cles(`${f.enonce} ${f.extrait}`)));
  const restent = new Set(cles(sansBalises(apres)));
  return cles(sansBalises(avant)).every((n) => !sources.has(n) || restent.has(n));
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

const MARQUEURS = /<!--(?:apport:[A-D]|\/apport)-->/g;
const marqueursDe = (h: string) => (h.match(MARQUEURS) ?? []).join("");
/** En dessous, le marqueur entoure un autre passage que celui d'origine. */
const RESSEMBLANCE_APPORT_MIN = 0.5;

/** Mêmes marqueurs, dans le même ordre, autour des mêmes passages. */
function apportsEnPlace(origine: string, propose: string): boolean {
  if (marqueursDe(origine) !== marqueursDe(propose)) return false;
  const b = extraireApports(propose);
  return extraireApports(origine).every(
    (x, i) => ressemblance(x.html, b[i]?.html ?? "") >= RESSEMBLANCE_APPORT_MIN,
  );
}

const apportsVides = (h: string) =>
  extraireApports(h).filter((x) => !/[\p{L}\p{N}]/u.test(sansBalises(x.html))).length;

/** Les blocs s'apparient rang à rang sans ambiguïté : même structure, aucun bloc déplacé. */
function appariables(a: Decoupe, b: Decoupe): boolean {
  if (a.blocs.length === 0 || a.blocs.length !== b.blocs.length) return false;
  if (a.blocs.some((x, i) => x.tag !== b.blocs[i]!.tag)) return false;
  if (a.glue.some((g, i) => serre(g) !== serre(b.glue[i]!))) return false;
  // Un marqueur passé d'un bloc à l'autre serait perdu ou doublé en mêlant les deux textes.
  if (a.blocs.some((x, i) => !apportsEnPlace(x.html, b.blocs[i]!.html))) return false;
  return b.blocs.every((y, i) => {
    const mienne = ressemblance(a.blocs[i]!.html, y.html);
    return a.blocs.every((x, j) => j === i || ressemblance(x.html, y.html) <= mienne);
  });
}

const offresDe = (h: string) => phrases(sansBalises(h)).filter(estOffre).map(normaliserTitre);
const porteUneOffre = (h: string) => offresDe(h).length > 0;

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

// ── Fusion d'un morceau ────────────────────────────────────────────────────────────────────────

/** Motif de refus d'un morceau proposé ; `null` : il est admis. */
type Controle = (candidat: string) => MotifRejetEdition | null;

function fusionnerMorceau(
  e: EntreeFusion,
  origine: string,
  propose: string,
  controler: Controle,
  calcul = false,
): { html: string; motifs: MotifRejetEdition[] } {
  if (propose === origine) return { html: origine, motifs: [] };
  const refuse = (motif: MotifRejetEdition) => ({ html: origine, motifs: [motif] });
  if (marqueursDe(origine) !== marqueursDe(propose)) return refuse("probleme_introduit");

  const a = decouper(origine);
  const b = decouper(propose);
  const exemples = blocsExemple(e, origine);
  const toujoursDOrigine = (x: Bloc) =>
    x.tag === "h2" ||
    porteUneOffre(x.html) ||
    (calcul ? LIEN_EXTERNE.test(x.html) : x.tag === "table" || exemples.has(x.html));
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
    const offres = new Set(offresDe(propose));
    if (
      intacts.some((x) => !propose.includes(x.html)) ||
      tables(a) !== tables(b) ||
      offresDe(origine).some((o) => !offres.has(o)) ||
      !apportsEnPlace(origine, propose)
    ) {
      return refuse("probleme_introduit");
    }
    const titre = a.blocs.find((x) => x.tag === "h2")?.html;
    if (titre !== undefined) candidat = propose.replace(/<h2[^>]*>[\s\S]*?<\/h2>/i, () => titre);
  }

  const motif = controler(candidat);
  if (motif === null) return { html: candidat, motifs };
  motifs.push(motif);
  // Un calcul refait se garde entier ou pas du tout : à moitié, il se contredirait.
  if (!paires || calcul) return { html: origine, motifs };
  let blocs = [...a.blocs];
  // Par moitiés : un seul bloc fautif ne coûte pas un contrôle complet par bloc.
  const admettre = (rangs: ReadonlyArray<number>): void => {
    if (rangs.length === 0) return;
    const essai = blocs.map((z, j) => (rangs.includes(j) ? b.blocs[j]! : z));
    if (controler(recoller(a.glue, essai)) === null) {
      blocs = essai;
    } else if (rangs.length > 1) {
      const milieu = Math.ceil(rangs.length / 2);
      admettre(rangs.slice(0, milieu));
      admettre(rangs.slice(milieu));
    }
  };
  admettre(
    a.blocs.flatMap((x, i) =>
      x.html !== b.blocs[i]!.html && !toujoursDOrigine(x) && (x.tag === "p" || x.tag === "li")
        ? [i]
        : [],
    ),
  );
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
  calculs: ReadonlySet<number> = new Set(),
): MotifRejetEdition | null {
  const x = morceauxDe(avant);
  const y = morceauxDe(apres);
  const questions = (a: ArticleRedige) =>
    JSON.stringify(a.faq.map((f) => normaliserTitre(f.question)));
  const memes = (m: Morceau, html: string) =>
    memesNombres(e, m.html, html) ||
    (typeof m.section === "number" && calculs.has(m.section) && calculAdmis(e, m.html, html));
  if (x.length !== y.length || x.some((m, i) => !memes(m, y[i]!.html))) {
    return "chiffres_modifies";
  }
  if (questions(avant) !== questions(apres)) return "faq_modifiee";
  if (!liensConformes(reponses(avant), reponses(apres), e.structure.liensInternes)) {
    return "liens_modifies";
  }
  if (marqueIntroduite(e, toutLeTexte(avant), toutLeTexte(apres))) return "regle_de_marque";
  if (problemeIntroduit(e, problemesDe(e, avant), apres)) return "probleme_introduit";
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
  const deja = problemesDe(e, avant);
  const calculs = sectionsDeCalcul(e.avis, avant);
  /** Le texte proposé ressemble plus à une AUTRE section (ou réponse de FAQ) : il a changé de place. */
  const vientDAilleurs = (k: number, propose: string): boolean => {
    const { section, html } = origines[k]!;
    if (propose === html || (typeof section !== "number" && section !== "faq")) return false;
    const mienne = ressemblance(html, propose);
    return origines.some(
      (m, j) =>
        j !== k &&
        typeof m.section === typeof section &&
        (typeof section === "number" || m.section === "faq") &&
        ressemblance(m.html, propose) > mienne,
    );
  };

  const retenus = origines.map((origine, k) => {
    const propose = proposes[k]!.html;
    // Morceau déplacé : son titre (ou sa question) est celui d'un autre rang.
    const titre = typeof origine.section === "number" ? h2De(propose) : "";
    const question =
      origine.section === "faq" ? normaliserTitre(apres.faq[k - premiereFaq]!.question) : "";
    if (
      (titre !== "" && titre !== titres[k] && titres.includes(titre)) ||
      (question !== "" &&
        question !== questions[k - premiereFaq] &&
        questions.includes(question)) ||
      vientDAilleurs(k, propose)
    ) {
      noter(origine.section, "probleme_introduit");
      return origine.html;
    }
    const calcul = typeof origine.section === "number" && calculs.has(origine.section);
    const porte = (html: string, phrase: string) =>
      ` ${normaliserTitre(sansBalises(html))} `.includes(` ${normaliserTitre(phrase)} `);
    const figees = (e.figees ?? []).filter((phrase) => porte(origine.html, phrase));
    const controler: Controle = (candidat) => {
      if (figees.some((phrase) => !porte(candidat, phrase))) return "probleme_introduit";
      if (
        !memesNombres(e, origine.html, candidat) &&
        !(calcul && calculAdmis(e, origine.html, candidat))
      )
        return "chiffres_modifies";
      if (!liensConformes(origine.html, candidat, e.structure.liensInternes)) {
        return "liens_modifies";
      }
      if (marqueIntroduite(e, origine.html, candidat)) return "regle_de_marque";
      if (apportsVides(candidat) > apportsVides(origine.html)) return "probleme_introduit";
      const essai = remonter(
        avant,
        origines.map((m, j) => (j === k ? candidat : m.html)),
      );
      return problemeIntroduit(e, deja, essai) ? "probleme_introduit" : null;
    };
    const r = fusionnerMorceau(e, origine.html, propose, controler, calcul);
    for (const motif of r.motifs) noter(origine.section, motif);
    return r.html;
  });

  const article: ArticleRedige = {
    ...remonter(avant, retenus),
    h1DansSortieBrute: apres.h1DansSortieBrute,
  };
  // Les contrôles sont rejoués sur le résultat : des morceaux admis un à un peuvent se cumuler.
  const global = controleGlobal(e, avant, article, calculs);
  if (global !== null) return { article: avant, rejets, motifRejet: global };
  return { article, rejets, motifRejet: null };
}

// ── Retour au texte d'origine, bloc par bloc (après la dernière vérification) ──────────────────

/** Chiffres et liens sortants d'un morceau : aucun ne doit se perdre ni se doubler. */
const trace = (html: string) =>
  JSON.stringify([
    cles(sansBalises(html)),
    hrefsDe(html)
      .filter((u) => /^https?:/i.test(u))
      .sort(),
  ]);

/**
 * Rétablit, dans `apres`, le bloc d'origine de chaque phrase donnée, PARTOUT où elle figure. Une
 * phrase dont le bloc ne s'apparie pas sans ambiguïté reste en place. Si l'éditeur a déplacé un
 * chiffre ou un lien d'un bloc à l'autre, c'est tout le morceau d'origine qui revient.
 * `retablies` : phrases qui ne sont plus nulle part ; `retablis` : texte des blocs d'origine revenus.
 */
export function retablirBlocs(
  avant: ArticleRedige,
  apres: ArticleRedige,
  douteuses: ReadonlyArray<string>,
): { article: ArticleRedige; retablies: string[]; retablis: string[] } {
  const rien = { article: apres, retablies: [], retablis: [] };
  if (douteuses.length === 0) return rien;
  const origines = morceauxDe(avant).map((m) => m.html);
  const courants = morceauxDe(apres).map((m) => m.html);
  if (origines.length !== courants.length || avant.faq.length !== apres.faq.length) return rien;
  const contient = (html: string, phrase: string) =>
    ` ${normaliserTitre(sansBalises(html))} `.includes(` ${normaliserTitre(phrase)} `);
  const retablis: string[] = [];
  const htmls = courants.map((courant, k) => {
    const origine = origines[k]!;
    let html = courant;
    for (const phrase of douteuses) {
      if (!contient(html, phrase)) continue;
      const a = decouper(origine);
      const b = decouper(html);
      const entier = a.blocs.length === 0 && b.blocs.length === 0;
      if (!entier && !appariables(a, b)) continue;
      const revient = (i: number) =>
        contient(b.blocs[i]!.html, phrase) && !contient(a.blocs[i]!.html, phrase);
      const rangs = b.blocs.flatMap((_, i) => (revient(i) ? [i] : []));
      if (entier ? contient(origine, phrase) : rangs.length === 0) continue;
      const mele = recoller(
        b.glue,
        b.blocs.map((x, i) => (rangs.includes(i) ? a.blocs[i]! : x)),
      );
      if (!entier && [html, origine].some((h) => trace(h) === trace(mele))) {
        html = mele;
        retablis.push(...rangs.map((i) => sansBalises(a.blocs[i]!.html)));
      } else {
        html = origine;
        retablis.push(sansBalises(origine));
      }
    }
    return html;
  });
  if (retablis.length === 0) return rien;
  const retablies = douteuses.filter(
    (p) => courants.some((h) => contient(h, p)) && !htmls.some((h) => contient(h, p)),
  );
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
