/**
 * File de MISE À JOUR CIBLÉE d'articles de blog déjà publiés, par liste fermée de slugs.
 * ÉTEINTE PAR DÉFAUT : seule la valeur exacte « true » de `MAJ_ARTICLES_ACTIVE` l'allume.
 *
 * Même modèle que `file-reecriture-cas.ts` : quota atomique réservé AVANT l'appel payant, plafond
 * de coût du jour, 3 essais au plus par article. Le texte n'est remplacé QUE s'il passe nos
 * contrôles de contenu (interdits, intention de recherche, réponse directe, passages citables,
 * FAQ de 6 à 8 questions, tableau, longueur, liens existants, méta), le contrôle doctrine, puis la
 * porte qualité (dans `enregistrer`). Sinon l'ancien texte reste. L'intention de recherche est
 * déterminée AVANT l'écriture et transmise à la réécriture. Une CAMPAGNE a son propre plafond de
 * coût et ses propres marqueurs « fait » et « essais ».
 *
 * Module PUR : toutes les dépendances sont injectées (aucune base, aucun réseau, aucun Claude).
 */

import { LONGUEUR_TITRE } from "../shared/titre-unique";
import { detecterInterdits, normaliserPourControle } from "@/lib/contenu/interdits-publication";
import type { DossierPreuves } from "../fact-check/verificateur-deux-phases";
import {
  doublonsDeFaq,
  questionsDeSectionFaq,
  TITRE_FAQ,
  type QuestionsPrises,
} from "./faq-doublons";
import { pointFinalActif } from "../porte-qualite/point-final";
import { validateIntentAlignment } from "./search-intent-validator";
import {
  compterMots,
  detecterPassagesCitables,
  extraireBlocs,
  PASSAGES_CITABLES_MIN,
  texteSansBalises,
} from "./passages-citables";

export type EnvFileMaj = Readonly<Record<string, string | undefined>>;
export type IntentionRecherche =
  | "informational"
  | "commercial_investigation"
  | "transactional"
  | "navigational"
  | "local"
  | "voice_search"
  | "ai_overview"
  | "featured_snippet";

/** Liste fermée (décision de Will). Extensible par `MAJ_ARTICLES_SLUGS`. */
export const SLUGS_MAJ_ARTICLES: ReadonlyArray<string> = [
  "ai-act-impact-eti-france-2026",
  "formation-ia-tourcoing-top-10",
];

/**
 * Articles DÉJÀ réécrits et publiés : jamais refaits, quelle que soit la campagne (le marqueur
 * « fait » est propre à chaque campagne, donc une nouvelle campagne ne le retrouverait pas).
 * Retirés aussi des extras de `MAJ_ARTICLES_SLUGS`.
 */
export const SLUGS_DEJA_FAITS: ReadonlyArray<string> = [
  "3-quick-wins-ia-operationnels-2026",
  "audit-conformite-ai-act-france-2026",
  "formation-ia-saint-etienne-guide-pratique",
  "formation-ia-houilles-pme",
  "formation-ia-angers",
  "audit-conformite-ia-rgpd-gonesse",
];

export const MAX_ESSAIS_PAR_ARTICLE = 3;
export const PLAFOND_MAJ_DEFAUT_USD = 60;
export const MAJ_PAR_JOUR_DEFAUT = 1;
export const MAJ_PAR_JOUR_MAX = 100;
export const SLUGS_MAX = 100;

/**
 * Campagne en cours : nomme les clés Redis et préfixe la raison des refus consignés. Seuls les
 * refus ainsi préfixés comptent (et sont validables).
 */
export const CAMPAGNE_MAJ = "2026-12-faits-verifies-3";
export const FAQ_MIN_MAJ = 6;
export const FAQ_MAX_MAJ = 8;
export const MOTS_MIN_MAJ = 1100;
/** Longueur demandée au rédacteur (la porte qualité garde MOTS_MIN_MAJ : aucun contrôle affaibli). */
export const MOTS_MIN_CONSIGNE_MAJ = 1300;
export const META_TITRE_MAX_SANS_MARQUE = LONGUEUR_TITRE.metaTitle.max;
export const META_TITRE_MIN = LONGUEUR_TITRE.metaTitle.min;
export const META_DESCRIPTION_MIN = 140;
export const META_DESCRIPTION_MAX = 160;
export const PLAFOND_CAMPAGNE_USD = 30;

export function majArticlesActive(env: EnvFileMaj = process.env): boolean {
  return env["MAJ_ARTICLES_ACTIVE"] === "true";
}

export function majArticlesParJour(env: EnvFileMaj = process.env): number {
  const v = Math.floor(Number(env["MAJ_ARTICLES_PAR_JOUR"]));
  if (!Number.isFinite(v) || v < 1) return MAJ_PAR_JOUR_DEFAUT;
  return Math.min(v, MAJ_PAR_JOUR_MAX);
}

export function plafondMajUsd(env: EnvFileMaj = process.env): number {
  const v = Number(env["MAJ_ARTICLES_PLAFOND_USD"]);
  return Number.isFinite(v) && v > 0 ? v : PLAFOND_MAJ_DEFAUT_USD;
}

/** Liste fermée + extras de l'env, sans doublon, bornée à 100. */
export function slugsMajArticles(env: EnvFileMaj = process.env): string[] {
  const extras = (env["MAJ_ARTICLES_SLUGS"] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set([...SLUGS_MAJ_ARTICLES, ...extras])]
    .filter((s) => !SLUGS_DEJA_FAITS.includes(s))
    .slice(0, SLUGS_MAX);
}

export interface ArticleAMettreAJour {
  readonly id: string;
  readonly slug: string;
  readonly titre: string;
  readonly html: string;
  /** Données réelles de l'article publié, pour la porte qualité (mise à jour). */
  readonly datePublication?: Date | null;
  readonly directAnswer?: string | null;
  readonly keyTakeaway?: string | null;
  /** Intention de recherche enregistrée sur l'article, si elle existe. */
  readonly intention: IntentionRecherche | null;
  readonly essais: number;
  /** Déjà mis à jour par cette file. */
  readonly fait: boolean;
  /** Motif (borné) du refus de l'essai précédent, retransmis dans la consigne de rédaction. */
  readonly motifPrecedent?: string;
}

/** À traiter : dans la liste, pas déjà fait, encore des essais ; ordre de la liste. */
export function articlesAMettreAJour(
  candidats: ReadonlyArray<ArticleAMettreAJour>,
  slugs: ReadonlyArray<string>,
): ArticleAMettreAJour[] {
  const rang = new Map(slugs.map((s, i) => [s, i] as const));
  return candidats
    .filter((c) => rang.has(c.slug) && !c.fait && c.essais < MAX_ESSAIS_PAR_ARTICLE)
    .sort((a, b) => (rang.get(a.slug) ?? 0) - (rang.get(b.slug) ?? 0));
}

/** Intention enregistrée, sinon devinée : une ville dans le slug → local, sinon informationnelle. */
export function intentionDe(
  a: Pick<ArticleAMettreAJour, "slug" | "intention">,
): IntentionRecherche {
  if (a.intention) return a.intention;
  if (/^formation-ia-/.test(a.slug)) return "local";
  return "informational";
}

const PAGES_ABSENTES = ["/glossaire/base-vectorielle", "/guides/mettre-en-place-ia-pme"];
const MOTS_INTERDITS = /qualiopi|\bopco\b|\bcpf\b|certification|certifi[ée]|financement|grenoble/i;
const GAIN_GARANTI = /aucun\s+gain\s+garanti/i;
const WILLIAMS_SEUL = /williams\s+seul/i;
// Ces deux contrôles de l'intention « locale » portent sur la page (JSON-LD, balises géo), pas
// sur le corps de l'article : on ne les reproche pas au texte.
const HORS_CORPS = /JSON-LD|geo\.region/i;

// Appliqué au texte normalisé (sans balises ni accents).
const MENTION_IA =
  /(?<![a-z])(?:genere|redige)e?s? (?:par|avec) (?:une |l')?(?:ia|intelligence artificielle)(?![a-z])/;
const MARQUE = /axion[\s-]?ia/i;
const GARANTI = /(?<![a-z])garantie?s?(?![a-z])/;

/** Mentions refusées partout : corps et méta. */
function mentionsInterdites(texte: string): string[] {
  const p: string[] = [];
  if (MOTS_INTERDITS.test(texte)) {
    p.push("mention interdite (certification, Qualiopi, CPF, OPCO, financement ou Grenoble)");
  }
  const interdits = detecterInterdits(texte, {
    actualite: false,
    financementPublicAutorise: false,
  });
  for (const i of interdits) p.push(`interdit de publication : ${i.code}`);
  if (GAIN_GARANTI.test(texte)) p.push("« Aucun gain garanti » interdit");
  if (WILLIAMS_SEUL.test(texte)) p.push("Axion-IA est une start-up avec collaborateurs");
  if (MENTION_IA.test(normaliserPourControle(texte))) {
    p.push("mention « généré ou rédigé par une IA » interdite");
  }
  return p;
}

/** FAQ obligatoire : 6 à 8 sous-titres en « ? », chacun suivi d'un paragraphe non vide. */
function problemesDeFaq(html: string): string[] {
  const apres = html.split(TITRE_FAQ)[1];
  if (apres === undefined) return ["FAQ obligatoire : section « Questions fréquentes » absente"];
  const section = apres.split(/<h2\b/i)[0] ?? "";
  const sousTitres = section.match(/<h3\b/gi)?.length ?? 0;
  const motif =
    /<h3[^>]*>((?:(?!<\/h3>)[\s\S])*)<\/h3>\s*<p(?:\s[^>]*)?>((?:(?!<\/p>)[\s\S])*)<\/p>/gi;
  const completes = [...section.matchAll(motif)].filter(
    (m) => texteSansBalises(m[1] ?? "").endsWith("?") && texteSansBalises(m[2] ?? "") !== "",
  ).length;
  if (completes < FAQ_MIN_MAJ || completes > FAQ_MAX_MAJ || completes !== sousTitres) {
    return [
      `FAQ : ${FAQ_MIN_MAJ} à ${FAQ_MAX_MAJ} questions suivies d'une réponse attendues (${completes} sur ${sousTitres})`,
    ];
  }
  return [];
}

/** Au moins un tableau avec en-tête et 3 lignes de contenu. */
export function aUnTableauUtile(html: string): boolean {
  return [...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)].some((m) => {
    const tableau = m[1] ?? "";
    if (!/<thead\b/i.test(tableau)) return false;
    const corps = tableau.replace(/<thead\b[^>]*>[\s\S]*?<\/thead>/gi, "");
    return (corps.match(/<tr\b/gi)?.length ?? 0) >= 3;
  });
}

/** Ce qui empêche d'écrire ce texte. Liste vide = le texte peut passer aux contrôles suivants. */
export function problemesDeContenu(html: string, intention: IntentionRecherche): string[] {
  const p: string[] = mentionsInterdites(html);
  for (const page of PAGES_ABSENTES) {
    if (html.includes(page)) p.push(`lien vers une page qui n'existe pas : ${page}`);
  }

  const premier = extraireBlocs(html, "p")[0];
  const nb = premier ? compterMots(premier) : 0;
  if (nb < 40 || nb > 60) {
    p.push(`réponse directe attendue de 40 à 60 mots sous le titre (${nb} mots)`);
  }
  if (detecterPassagesCitables(html).citables.length < PASSAGES_CITABLES_MIN) {
    p.push(`moins de ${PASSAGES_CITABLES_MIN} passages citables (40 à 80 mots autonomes)`);
  }

  const citations = [...html.matchAll(/<a\b[^>]*href=["']https?:\/\/[^"']+["']/gi)].length;
  const titreH2 = extraireBlocs(html, "h2")[0] ?? "";
  const intent = validateIntentAlignment({
    intent: intention,
    slug: "mise-a-jour",
    title: titreH2,
    metaDescription: "",
    bodyHtml: html,
    citationCount: citations,
    hasPrimaryCta: true,
    hasComparisonTable: /<table\b/i.test(html),
  });
  for (const h of intent.hardFails) {
    if (!HORS_CORPS.test(h)) p.push(`intention de recherche : ${h}`);
  }

  p.push(...problemesDeFaq(html));
  if (!aUnTableauUtile(html)) {
    p.push("tableau attendu : un <thead> et au moins 3 lignes de contenu");
  }
  const mots = compterMots(texteSansBalises(html));
  if (mots < MOTS_MIN_MAJ) p.push(`texte trop court : ${mots} mots (minimum ${MOTS_MIN_MAJ})`);
  return p;
}

export class SortieMajIllisible extends Error {
  constructor() {
    super("Sortie de mise à jour illisible");
    this.name = "SortieMajIllisible";
  }
}

export interface SortieMaj {
  readonly metaTitre: string;
  readonly metaDescription: string;
  readonly html: string;
}

/** Découpe la réponse du modèle : « TITRE_SEO », « DESCRIPTION_SEO », « ---HTML--- », HTML. */
export function lireSortieMaj(brut: string): SortieMaj {
  const m =
    /^\s*TITRE_SEO[ \t]*:[ \t]*(\S[^\r\n]*)\r?\n\s*DESCRIPTION_SEO[ \t]*:[ \t]*(\S[^\r\n]*)\r?\n\s*---HTML---[ \t]*\r?\n([\s\S]+)$/.exec(
      brut.replace(/^\s*```[a-z]*[ \t]*\r?\n/i, ""),
    );
  const html = (m?.[3] ?? "").trim();
  if (!m || !html) throw new SortieMajIllisible();
  return { metaTitre: (m[1] ?? "").trim(), metaDescription: (m[2] ?? "").trim(), html };
}

/** Ce qui empêche d'écrire ces méta. Liste vide = conformes. */
export function problemesDeMeta(metaTitre: string, metaDescription: string): string[] {
  const p: string[] = [];
  const t = metaTitre.length;
  if (t < META_TITRE_MIN || t > META_TITRE_MAX_SANS_MARQUE) {
    p.push(
      `titre SEO de ${META_TITRE_MIN} à ${META_TITRE_MAX_SANS_MARQUE} caractères attendu (${t})`,
    );
  }
  if (MARQUE.test(metaTitre)) p.push("titre SEO : sans « Axion-IA »");
  const d = metaDescription.length;
  if (d < META_DESCRIPTION_MIN || d > META_DESCRIPTION_MAX) {
    p.push(
      `description SEO de ${META_DESCRIPTION_MIN} à ${META_DESCRIPTION_MAX} caractères attendue (${d})`,
    );
  }
  const texte = `${metaTitre}. ${metaDescription}`;
  p.push(...mentionsInterdites(texte).map((x) => `méta : ${x}`));
  if (GARANTI.test(normaliserPourControle(texte))) p.push("méta : « garanti » interdit");
  return p;
}

/** Attache à l'erreur le coût DÉJÀ payé avant l'échec (dossier, réponse illisible). */
export function avecCout(e: unknown, coutUsd: number): unknown {
  if (e instanceof Error) Object.assign(e, { coutUsd });
  return e;
}

function coutDeLErreur(e: unknown): number {
  const c = e instanceof Error ? (e as { coutUsd?: unknown }).coutUsd : undefined;
  return typeof c === "number" && Number.isFinite(c) && c > 0 ? c : 0;
}

export interface TexteReecrit {
  readonly html: string;
  readonly metaTitre: string;
  readonly metaDescription: string;
  readonly coutUsd: number;
  /** Dossier de preuves déjà payé : l'écriture ne le refait pas. */
  readonly dossier?: DossierPreuves;
}

export interface DependancesFileMaj {
  readonly env?: EnvFileMaj;
  /** Réserve ATOMIQUEMENT une mise à jour du jour (INCR) ; rend le compteur après réservation. */
  readonly reserverQuota: () => Promise<number>;
  /** Coût déjà dépensé aujourd'hui par cette file, en dollars. */
  readonly coutAujourdhuiUsd: () => Promise<number>;
  /** Coût déjà dépensé par la campagne en cours, tous jours confondus, en dollars. */
  readonly coutCampagneUsd: () => Promise<number>;
  /** Articles de la liste publiés (lecture seule). */
  readonly candidats: (
    slugs?: ReadonlyArray<string>,
  ) => Promise<ReadonlyArray<ArticleAMettreAJour>>;
  /** Compte l'essai et le coût (toujours appelée après la tentative : `finally`). */
  readonly noter: (a: { readonly articleId: string; readonly coutUsd: number }) => Promise<void>;
  /** Questions de FAQ déjà portées par les AUTRES articles publiés (lecture seule, bornée). */
  readonly questionsPrises: (article: ArticleAMettreAJour) => Promise<QuestionsPrises>;
  /** Réécrit l'article pour 2027. L'intention est déjà déterminée. */
  readonly reecrire: (a: {
    readonly article: ArticleAMettreAJour;
    readonly intention: IntentionRecherche;
    readonly questionsPrises?: QuestionsPrises;
  }) => Promise<TexteReecrit>;
  /** Contrôle doctrine (`checkDoctrine`) : liste des violations bloquantes, vide si conforme. */
  readonly controlerDoctrine: (html: string) => Promise<ReadonlyArray<string>>;
  /** Écrit via la porte qualité et le verrou. Peut refuser en rendant `false` (ou `{ ecrit: false, motif }` : étape et codes du refus). */
  readonly enregistrer: (a: {
    readonly article: ArticleAMettreAJour;
    readonly html: string;
    readonly metaTitre: string;
    readonly metaDescription: string;
    readonly dossier?: DossierPreuves;
  }) => Promise<boolean | { readonly ecrit: false; readonly motif?: string }>;
  /** Pose le marqueur « mis à jour » : l'article ne revient plus dans la file. */
  readonly marquerFait: (articleId: string) => Promise<void>;
  /**
   * Passage ciblé forcé : liste de slugs qui remplace la liste fermée pour CE passage. N'allume rien
   * (la file doit être active) et ne contourne ni le quota du jour, ni le plafond de coût, ni
   * « fait », ni la limite d'essais, ni les refus consignés : un slug déjà fait n'est pas retraité.
   */
  readonly slugsForces?: ReadonlyArray<string>;
  /** Trace de fin de traitement d'un article (journal, suivi). Facultative ; sa panne est sans effet. */
  readonly tracer?: (t: TraceMajArticle) => Promise<void>;
  /**
   * Garde le texte refusé (avant, après, raison) pour la liste « Refusés à valider ». Facultative ;
   * un échec ici ne change jamais le résultat de la file.
   */
  readonly consignerRefus?: (a: {
    readonly article: ArticleAMettreAJour;
    readonly html: string;
    readonly raison: string;
  }) => Promise<void>;
}

export type StatutMajArticle =
  | "mis-a-jour"
  | "erreur-reecriture"
  | "refuse-par-controle"
  | "refuse-par-doctrine"
  | "non-enregistre";

/** Étape où le traitement d'un article s'est arrêté (ou a abouti : « ecriture »). Le brief (intention) ne peut pas échouer : pas d'étape propre. */
export type EtapeMajArticle = "redaction" | "verification" | "porte-qualite" | "ecriture";

export interface TraceMajArticle {
  readonly slug: string;
  readonly statut: StatutMajArticle;
  readonly etape: EtapeMajArticle;
  /** NOM de l'erreur d'appel (jamais son message : il peut contenir une clé ou une réponse d'API). */
  readonly erreur?: string;
  readonly nbProblemes?: number;
  /** Libellés des problèmes d'un refus (bornés, sans texte d'article ni clé). */
  readonly problemes?: ReadonlyArray<string>;
}

/** Libellés de refus bornés pour la trace : le texte cité entre « » est masqué. */
export function libellesPourTrace(problemes: ReadonlyArray<string>): string[] {
  return problemes.slice(0, 8).map((p) =>
    p
      .replace(/«[^»]*»/g, "« … »")
      .replace(/sk-ant-[A-Za-z0-9_-]+/g, "[clé masquée]")
      .slice(0, 160),
  );
}

/**
 * Nom d'erreur sûr : `nom` ou `nom:code` (ex. `BlogClaudeRefusError:eteint`). Lettres, chiffres,
 * `_`, `.`, `-` seulement ; jamais le message. Un code hors de ce format est ignoré.
 */
export function nomErreur(e: unknown): string {
  const n = e instanceof Error ? e.name : "";
  const nom = /^[A-Za-z][A-Za-z0-9_.-]{0,79}$/.test(n) ? n : "ErreurInconnue";
  const c = e instanceof Error ? (e as { code?: unknown }).code : undefined;
  const base = typeof c === "string" && /^[A-Za-z0-9_.-]{1,60}$/.test(c) ? `${nom}:${c}` : nom;
  const detail = e instanceof Error ? (e as { detail?: unknown }).detail : undefined;
  return base !== nom && typeof detail === "string" && /^[A-Za-z0-9_.-]{1,40}$/.test(detail)
    ? `${base}:${detail}`
    : base;
}

export interface ResultatMajArticle {
  readonly statut: StatutMajArticle;
  readonly etape: EtapeMajArticle;
  readonly erreur?: string;
  readonly slug: string;
  readonly problemes?: ReadonlyArray<string>;
  readonly coutUsd: number;
}

export type StatutFileMaj = "desactive" | "quota" | "plafond" | "rien-a-faire" | "termine";

export interface ResultatFileMaj {
  readonly statut: StatutFileMaj;
  readonly resultats: ReadonlyArray<ResultatMajArticle>;
  readonly coutUsd: number;
}

/** `enregistrer` ne dit pas pourquoi : porte qualité, conformité, faits ou verrou. */
export const RAISON_NON_ENREGISTRE =
  "Refusé à l'écriture : porte qualité, conformité, vérification des faits ou verrou";

async function consigner(
  d: DependancesFileMaj,
  article: ArticleAMettreAJour,
  html: string,
  raison: string,
): Promise<void> {
  try {
    await d.consignerRefus?.({ article, html, raison });
  } catch {
    // La liste est une aide à la relecture : sa panne ne doit pas faire échouer la file.
  }
}

async function traiter(
  d: DependancesFileMaj,
  article: ArticleAMettreAJour,
): Promise<ResultatMajArticle> {
  const res = await traiterSansTrace(d, article);
  try {
    await d.tracer?.({
      slug: res.slug,
      statut: res.statut,
      etape: res.etape,
      ...(res.erreur ? { erreur: res.erreur } : {}),
      ...(res.problemes
        ? { nbProblemes: res.problemes.length, problemes: libellesPourTrace(res.problemes) }
        : {}),
    });
  } catch {
    // La trace est une aide : sa panne ne doit pas faire échouer la file.
  }
  return res;
}

async function traiterSansTrace(
  d: DependancesFileMaj,
  article: ArticleAMettreAJour,
): Promise<ResultatMajArticle> {
  // Intention déterminée AVANT l'écriture, puis imposée à la réécriture et au contrôle.
  const intention = intentionDe(article);
  let r: TexteReecrit;
  let questionsPrises: QuestionsPrises;
  let cout = 0;
  try {
    // Lues AVANT l'appel payant : le modèle les évite, et une base en panne ne coûte rien.
    questionsPrises = await d.questionsPrises(article);
    r = await d.reecrire({ article, intention, questionsPrises });
    cout = r.coutUsd;
  } catch (e) {
    cout = coutDeLErreur(e);
    return {
      statut: "erreur-reecriture",
      etape: "redaction",
      erreur: nomErreur(e),
      slug: article.slug,
      coutUsd: cout,
    };
  } finally {
    await d.noter({ articleId: article.id, coutUsd: cout });
  }
  const problemes = [
    ...problemesDeContenu(r.html, intention),
    ...problemesDeMeta(r.metaTitre, r.metaDescription),
    ...doublonsDeFaq(questionsDeSectionFaq(r.html), questionsPrises),
  ];
  if (problemes.length > 0) {
    await consigner(d, article, r.html, `Contrôle de contenu : ${problemes.join(" ; ")}`);
    return {
      statut: "refuse-par-controle",
      etape: "verification",
      slug: article.slug,
      problemes,
      coutUsd: r.coutUsd,
    };
  }
  const doctrine = await d.controlerDoctrine(r.html);
  if (doctrine.length > 0) {
    await consigner(d, article, r.html, `Contrôle doctrine : ${doctrine.join(" ; ")}`);
    return {
      statut: "refuse-par-doctrine",
      etape: "verification",
      slug: article.slug,
      problemes: doctrine,
      coutUsd: r.coutUsd,
    };
  }
  const issue = await d.enregistrer({
    article,
    html: r.html,
    metaTitre: r.metaTitre,
    metaDescription: r.metaDescription,
    ...(r.dossier ? { dossier: r.dossier } : {}),
  });
  const ecrit = issue === true;
  if (!ecrit) {
    const motif =
      typeof issue === "object" && issue.motif && /^[A-Za-z0-9_.:,-]{1,200}$/.test(issue.motif)
        ? issue.motif
        : undefined;
    await consigner(
      d,
      article,
      r.html,
      motif ? `${RAISON_NON_ENREGISTRE} [${motif}]` : RAISON_NON_ENREGISTRE,
    );
    return {
      statut: "non-enregistre",
      etape: "porte-qualite",
      ...(motif ? { erreur: motif } : {}),
      slug: article.slug,
      coutUsd: r.coutUsd,
    };
  }
  await d.marquerFait(article.id);
  return { statut: "mis-a-jour", etape: "ecriture", slug: article.slug, coutUsd: r.coutUsd };
}

export async function executerFileMajArticles(d: DependancesFileMaj): Promise<ResultatFileMaj> {
  const env = d.env ?? process.env;
  // Porte qualité éteinte : aucune écriture ne serait permise. Sortir AVANT toute dépense,
  // sans consigner de refus.
  if (!majArticlesActive(env) || !pointFinalActif(env)) {
    return { statut: "desactive", resultats: [], coutUsd: 0 };
  }

  const parJour = majArticlesParJour(env);
  const plafond = plafondMajUsd(env);
  const resultats: ResultatMajArticle[] = [];
  let total = 0;
  let statut: StatutFileMaj = "rien-a-faire";
  const vus = new Set<string>();
  const forces = [...new Set((d.slugsForces ?? []).map((s) => s.trim()).filter(Boolean))].slice(
    0,
    SLUGS_MAX,
  );
  const slugsDuPassage = (forces.length > 0 ? forces : slugsMajArticles(env)).filter(
    (s) => !SLUGS_DEJA_FAITS.includes(s),
  );
  // Lu UNE fois : `noter` écrit déjà le coût de chaque article dans le compteur du jour,
  // donc relire ce compteur à chaque tour et y ajouter `total` compterait le coût deux fois.
  const coutAvantPassage = await d.coutAujourdhuiUsd();
  const coutCampagneAvant = await d.coutCampagneUsd();

  for (let i = 0; i < parJour; i++) {
    if (coutAvantPassage + total >= plafond || coutCampagneAvant + total >= PLAFOND_CAMPAGNE_USD) {
      statut = resultats.length > 0 ? "termine" : "plafond";
      break;
    }
    const restants = articlesAMettreAJour(await d.candidats(slugsDuPassage), slugsDuPassage).filter(
      (a) => !vus.has(a.id),
    );
    const article = restants[0];
    if (!article) {
      statut = resultats.length > 0 ? "termine" : "rien-a-faire";
      break;
    }
    // Quota réservé AVANT l'appel payant : deux lancements en même temps ne paient pas deux fois.
    if ((await d.reserverQuota()) > parJour) {
      statut = resultats.length > 0 ? "termine" : "quota";
      break;
    }
    vus.add(article.id);
    const res = await traiter(d, article);
    resultats.push(res);
    total += res.coutUsd;
    statut = "termine";
  }
  return { statut, resultats, coutUsd: total };
}
