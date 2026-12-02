/**
 * File de MISE À JOUR CIBLÉE d'articles de blog déjà publiés, par liste fermée de slugs.
 * ÉTEINTE PAR DÉFAUT : seule la valeur exacte « true » de `MAJ_ARTICLES_ACTIVE` l'allume.
 *
 * Même modèle que `file-reecriture-cas.ts` : quota atomique réservé AVANT l'appel payant, plafond
 * de coût du jour, 3 essais au plus par article. Le texte n'est remplacé QUE s'il passe nos
 * contrôles de contenu (interdits, intention de recherche, réponse directe, passages citables,
 * FAQ réelle, liens existants), le contrôle doctrine, puis la porte qualité (dans `enregistrer`).
 * Sinon l'ancien texte reste. L'intention de recherche est déterminée AVANT l'écriture et
 * transmise à la réécriture.
 *
 * Module PUR : toutes les dépendances sont injectées (aucune base, aucun réseau, aucun Claude).
 */

import { detecterInterdits } from "@/lib/contenu/interdits-publication";
import { validateIntentAlignment } from "./search-intent-validator";
import {
  compterMots,
  detecterPassagesCitables,
  extraireBlocs,
  PASSAGES_CITABLES_MIN,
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
  "3-quick-wins-ia-operationnels-2026",
  "audit-conformite-ai-act-france-2026",
  "formation-ia-tourcoing-top-10",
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
  return [...new Set([...SLUGS_MAJ_ARTICLES, ...extras])].slice(0, SLUGS_MAX);
}

export interface ArticleAMettreAJour {
  readonly id: string;
  readonly slug: string;
  readonly titre: string;
  readonly html: string;
  /** Intention de recherche enregistrée sur l'article, si elle existe. */
  readonly intention: IntentionRecherche | null;
  readonly essais: number;
  /** Déjà mis à jour par cette file. */
  readonly fait: boolean;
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

/** Ce qui empêche d'écrire ce texte. Liste vide = le texte peut passer aux contrôles suivants. */
export function problemesDeContenu(html: string, intention: IntentionRecherche): string[] {
  const p: string[] = [];
  if (MOTS_INTERDITS.test(html)) {
    p.push("mention interdite (certification, Qualiopi, CPF, OPCO, financement ou Grenoble)");
  }
  const interdits = detecterInterdits(html, { actualite: false, financementPublicAutorise: false });
  for (const i of interdits) p.push(`interdit de publication : ${i.code}`);
  if (GAIN_GARANTI.test(html)) p.push("« Aucun gain garanti » interdit");
  if (WILLIAMS_SEUL.test(html)) p.push("Axion-IA est une start-up avec collaborateurs");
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

  // FAQ : jamais comblée. Une section « FAQ » doit porter de vraies questions.
  if (/<h2[^>]*>\s*(?:FAQ|Questions fréquentes|Foire aux questions)/i.test(html)) {
    const apres =
      html.split(/<h2[^>]*>\s*(?:FAQ|Questions fréquentes|Foire aux questions)/i)[1] ?? "";
    const section = apres.split(/<h2\b/i)[0] ?? "";
    const questions = [...section.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/gi)].filter((m) =>
      (m[1] ?? "").includes("?"),
    );
    if (questions.length === 0)
      p.push("FAQ sans vraie question : la retirer plutôt que la combler");
  }
  return p;
}

export interface DependancesFileMaj {
  readonly env?: EnvFileMaj;
  /** Réserve ATOMIQUEMENT une mise à jour du jour (INCR) ; rend le compteur après réservation. */
  readonly reserverQuota: () => Promise<number>;
  /** Coût déjà dépensé aujourd'hui par cette file, en dollars. */
  readonly coutAujourdhuiUsd: () => Promise<number>;
  /** Articles de la liste publiés (lecture seule). */
  readonly candidats: (
    slugs?: ReadonlyArray<string>,
  ) => Promise<ReadonlyArray<ArticleAMettreAJour>>;
  /** Compte l'essai et le coût (toujours appelée après la tentative : `finally`). */
  readonly noter: (a: { readonly articleId: string; readonly coutUsd: number }) => Promise<void>;
  /** Réécrit l'article pour 2027. L'intention est déjà déterminée. */
  readonly reecrire: (a: {
    readonly article: ArticleAMettreAJour;
    readonly intention: IntentionRecherche;
  }) => Promise<{ readonly html: string; readonly coutUsd: number }>;
  /** Contrôle doctrine (`checkDoctrine`) : liste des violations bloquantes, vide si conforme. */
  readonly controlerDoctrine: (html: string) => Promise<ReadonlyArray<string>>;
  /** Écrit via la porte qualité et le verrou. Peut refuser en rendant `false`. */
  readonly enregistrer: (a: {
    readonly article: ArticleAMettreAJour;
    readonly html: string;
  }) => Promise<boolean>;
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
}

/**
 * Nom d'erreur sûr : `nom` ou `nom:code` (ex. `BlogClaudeRefusError:eteint`). Lettres, chiffres,
 * `_`, `.`, `-` seulement ; jamais le message. Un code hors de ce format est ignoré.
 */
export function nomErreur(e: unknown): string {
  const n = e instanceof Error ? e.name : "";
  const nom = /^[A-Za-z][A-Za-z0-9_.-]{0,79}$/.test(n) ? n : "ErreurInconnue";
  const c = e instanceof Error ? (e as { code?: unknown }).code : undefined;
  return typeof c === "string" && /^[A-Za-z0-9_.-]{1,60}$/.test(c) ? `${nom}:${c}` : nom;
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
      ...(res.problemes ? { nbProblemes: res.problemes.length } : {}),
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
  let r: { readonly html: string; readonly coutUsd: number };
  let cout = 0;
  try {
    r = await d.reecrire({ article, intention });
    cout = r.coutUsd;
  } catch (e) {
    return {
      statut: "erreur-reecriture",
      etape: "redaction",
      erreur: nomErreur(e),
      slug: article.slug,
      coutUsd: 0,
    };
  } finally {
    await d.noter({ articleId: article.id, coutUsd: cout });
  }
  const problemes = problemesDeContenu(r.html, intention);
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
  if (!(await d.enregistrer({ article, html: r.html }))) {
    await consigner(d, article, r.html, RAISON_NON_ENREGISTRE);
    return {
      statut: "non-enregistre",
      etape: "porte-qualite",
      slug: article.slug,
      coutUsd: r.coutUsd,
    };
  }
  await d.marquerFait(article.id);
  return { statut: "mis-a-jour", etape: "ecriture", slug: article.slug, coutUsd: r.coutUsd };
}

export async function executerFileMajArticles(d: DependancesFileMaj): Promise<ResultatFileMaj> {
  const env = d.env ?? process.env;
  if (!majArticlesActive(env)) return { statut: "desactive", resultats: [], coutUsd: 0 };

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
  const slugsDuPassage = forces.length > 0 ? forces : slugsMajArticles(env);
  // Lu UNE fois : `noter` écrit déjà le coût de chaque article dans le compteur du jour,
  // donc relire ce compteur à chaque tour et y ajouter `total` compterait le coût deux fois.
  const coutAvantPassage = await d.coutAujourdhuiUsd();

  for (let i = 0; i < parJour; i++) {
    if (coutAvantPassage + total >= plafond) {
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
