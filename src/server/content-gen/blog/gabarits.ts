/**
 * Gabarits d'articles de blog : correspondance ContentType → gabarit
 * (PLAN gabarits-articles §3). Fonctions pures, sans accès base.
 */
import type { ContentType } from "../../../../prisma/generated/client";
import { GABARIT_PAR_MODELE, modeleDuPayload } from "../plan-365/type-du-titre";

export const GABARITS_ARTICLE = [
  "analyse",
  "guide",
  "comparatif",
  "selection",
  "cas",
  "definition",
  "faq",
  "chiffres",
] as const;

export type GabaritArticle = (typeof GABARITS_ARTICLE)[number];

/**
 * Table exhaustive : l'ajout d'une valeur à l'énumération Prisma `ContentType`
 * casse la compilation tant que la table n'est pas complétée.
 * `blog_from_rss` (actualités) est servi sur /actualites : repli sur l'analyse.
 */
export const GABARIT_PAR_TYPE: Record<ContentType, GabaritArticle> = {
  blog_article: "analyse",
  blog_from_keywords: "analyse",
  blog_from_title: "analyse",
  long_tail_keyword: "analyse",
  pain_point_solution: "analyse",
  landing_ville: "analyse",
  blog_from_rss: "analyse",
  how_to_x_in_y: "guide",
  calculator_roi: "guide",
  guide_pilier: "guide",
  comparison: "comparatif",
  vs_comparator: "comparatif",
  alternative_to: "comparatif",
  top_x_in_y: "selection",
  best_for_x_in_y: "selection",
  case_study_local: "cas",
  what_is_x: "definition",
  glossary_term: "definition",
  faq_standalone: "faq",
  faq_geo: "faq",
  qa_derived: "faq",
  barometer_insight: "chiffres",
};

/** Lignes de tableau (en-tête compris) à partir desquelles un tableau fait un comparatif. */
const SEUIL_LIGNES_TABLEAU = 3;
/** Étapes numérotées à partir desquelles une liste fait un guide. */
const SEUIL_ETAPES = 3;

function compterLignesDuPlusGrandTableau(html: string): number {
  let max = 0;
  for (const m of html.matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
    const n = (m[0].match(/<tr\b/gi) ?? []).length;
    if (n > max) max = n;
  }
  return max;
}

function compterEtapesDuPlusGrandOl(html: string): number {
  let max = 0;
  for (const m of html.matchAll(/<ol\b[\s\S]*?<\/ol>/gi)) {
    const n = (m[0].match(/<li\b/gi) ?? []).length;
    if (n > max) max = n;
  }
  return max;
}

/**
 * Repli pour un type inconnu (article saisi en console, article en fichier) :
 * tableau d'au moins 3 lignes → comparatif ; liste numérotée d'au moins 3
 * étapes → guide ; sinon analyse.
 */
export function gabaritDeRepli(html: string | null | undefined): GabaritArticle {
  if (!html) return "analyse";
  if (compterLignesDuPlusGrandTableau(html) >= SEUIL_LIGNES_TABLEAU) return "comparatif";
  if (compterEtapesDuPlusGrandOl(html) >= SEUIL_ETAPES) return "guide";
  return "analyse";
}

/** Types dont le gabarit « analyse » est un défaut, pas un choix : seuls ceux-là sont requalifiés. */
const TYPES_A_DETECTER: ReadonlySet<ContentType> = new Set<ContentType>([
  "blog_article",
  "blog_from_keywords",
  "blog_from_title",
  "long_tail_keyword",
  "pain_point_solution",
]);

/** Lignes de tableau (en-tête compris) pour requalifier un ancien article en comparatif. */
const SEUIL_LIGNES_TABLEAU_ANCIEN = 4;
/** Titres H2 « Étape n » à partir desquels un ancien article est un guide sans ambiguïté. */
const SEUIL_H2_ETAPES = 2;
/** Titres H2 à partir desquels une sélection ou une FAQ est nette. */
const SEUIL_H2_SELECTION = 3;
const SEUIL_H2_QUESTIONS = 3;

const texteBrut = (html: string): string =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const sansAccents = (s: string): string =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’`]/g, "'");

function titresH2(html: string): string[] {
  return [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) => texteBrut(m[1] ?? ""));
}

function titreEffectif(titre: string | null | undefined, html: string): string {
  if (titre?.trim()) return titre.trim();
  const h1 = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  return h1 ? texteBrut(h1[1] ?? "") : "";
}

const DEBUT_QUESTION =
  /^(?:comment|pourquoi|quel(?:le)?s?|quand|combien|est-ce|qu'|que |qui |ou |peut-on|faut-il|doit-on|puis-je|a-t-on|y a-t-il)/;

/**
 * Détection PRUDENTE pour un ancien article sans `modele` (écrit avant le plan 2027) : un seul
 * signal net suffit ; au moindre doute, « analyse ». Le gabarit « chiffres » n'est jamais
 * détecté : il exige un relevé structuré que l'ancien HTML n'a pas. Pas de prix, pas de calcul
 * en base : fonction pure sur le HTML et le titre.
 */
export function gabaritDetecte(
  html: string | null | undefined,
  titre?: string | null,
): GabaritArticle {
  if (!html) return "analyse";
  const t = sansAccents(titreEffectif(titre, html));
  const h2 = titresH2(html).map(sansAccents);

  if (compterLignesDuPlusGrandTableau(html) >= SEUIL_LIGNES_TABLEAU_ANCIEN) return "comparatif";

  const h2Etapes = h2.filter((x) => /^(?:etape|step)\s+\d+\b/.test(x)).length;
  if (
    h2Etapes >= SEUIL_H2_ETAPES ||
    (compterEtapesDuPlusGrandOl(html) >= SEUIL_ETAPES &&
      /\b(?:guide|pas a pas|etapes|tutoriel|comment (?:mettre|creer|configurer|installer|automatiser|deployer|utiliser|choisir|former))\b/.test(
        t,
      ))
  ) {
    return "guide";
  }

  if (
    /^(?:qu'est-ce (?:que|qu')|qu'est ce|definition\b|c'est quoi)/.test(t) ||
    (/\bdefinition\b/.test(t) && h2.length <= 8)
  ) {
    return "definition";
  }

  if (/etudes? de cas|retours? d'experience/.test(t)) return "cas";

  if (
    /^(?:\d{1,2})\s+(?:meilleur|outils?|solutions?|logiciels?|applications?|alternatives?)/.test(
      t,
    ) ||
    /\bselection (?:de|des)\b/.test(t)
  ) {
    if (h2.length >= SEUIL_H2_SELECTION) return "selection";
  }

  const questions = h2.filter((x) => DEBUT_QUESTION.test(x) || x.endsWith("?")).length;
  if (
    h2.length >= SEUIL_H2_QUESTIONS &&
    questions * 2 > h2.length &&
    (t.endsWith("?") || /\bquestions?\b|\bfaq\b/.test(t))
  ) {
    return "faq";
  }

  return "analyse";
}

/**
 * Gabarit d'un article : par type de contenu, sinon heuristique de repli sur le HTML.
 * Un type dont le gabarit est « analyse » par défaut (ancien article, sans `modele`) passe par
 * `gabaritDetecte` : calculé à l'affichage, jamais écrit en base.
 */
export function gabaritPourType(
  type: ContentType | null | undefined,
  html: string | null | undefined,
  titre?: string | null,
): GabaritArticle {
  const gabarit =
    type && Object.hasOwn(GABARIT_PAR_TYPE, type) ? GABARIT_PAR_TYPE[type] : undefined;
  if (gabarit === "analyse" && type && TYPES_A_DETECTER.has(type)) {
    return gabaritDetecte(html, titre);
  }
  return gabarit ?? gabaritDeRepli(html);
}

/**
 * Gabarit d'un article généré : le modèle du titre (Plan 365, repère `typeDuTitre`)
 * d'abord, sinon le type de contenu (`gabaritPourType`, avec détection pour les anciens
 * articles). Un job avec modèle garde exactement son gabarit.
 */
export function gabaritPourJob(
  job: { contentType?: ContentType | null; inputPayload?: unknown } | null | undefined,
  html: string | null | undefined,
  titre?: string | null,
): GabaritArticle {
  const modele = modeleDuPayload(job?.inputPayload);
  if (modele) return GABARIT_PAR_MODELE[modele];
  return gabaritPourType(job?.contentType, html, titre);
}
