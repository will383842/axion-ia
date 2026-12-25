import { familleVisuelle, prefixeFait } from "@/lib/knowledge/visuel-fiche";

/**
 * Textes de la base de connaissances v2027 (maquettes `maquette-connaissances.html` et `maquette-connaissances-fiche.html`).
 * Les fiches viennent de la base ; ici : le cadre éditorial. Aucun prix, aucune durée.
 */
export const TITRE_CONNAISSANCES_2027 = "Base de connaissances IA pour décideurs · Axion-IA.com";
export const TITRE_CONNAISSANCES_PAGE_2027 = "Base de connaissances IA";

export const DESCRIPTION_CONNAISSANCES_2027 =
  "Chiffres sourcés, méthodes et comparatifs sur l’IA, de l’artisan au dirigeant d’entreprise, d’association ou de collectivité. Des réponses simples.";

export const BREF_CONNAISSANCES_2027 =
  "La base de connaissances d’Axion-IA.com rassemble des chiffres sourcés, des méthodes, des comparatifs et des définitions sur l’IA en entreprise, pour décider simplement. Chaque fiche cite ses sources et sa date de consultation.";

export const FAQ_CONNAISSANCES_2027 = [
  {
    q: "Qu’est-ce que la base de connaissances d’Axion-IA.com ?",
    r: "Des fiches courtes sur l’IA en entreprise : un chiffre sourcé, une méthode, une comparaison ou une définition. Chaque fiche cite ses sources.",
  },
  {
    q: "Les chiffres sont-ils fiables ?",
    r: "Chaque chiffre vient d’une source publique citée, par exemple l’Insee, avec le périmètre exact de l’enquête et la date de consultation. Sans source identifiable, nous ne publions pas de chiffre, et nous indiquons toujours à quelles entreprises il s’applique.",
  },
  {
    q: "Comment trouver une fiche ?",
    r: "Par la recherche, ou en parcourant la liste, du plus récent au plus ancien. Chaque fiche indique son type : chiffre, méthode, comparatif ou définition. Les fiches liées se trouvent au bas de chaque page.",
  },
  {
    q: "Peut-on citer une fiche ?",
    r: "Oui. Citez la source d’origine indiquée sur la fiche, puis la fiche d’Axion-IA.com si vous le souhaitez. Chaque fiche porte sa date de mise à jour pour que vous sachiez à quelle version vous vous référez.",
  },
] as const;

/** Libellé d'une fiche dont ni le type ni la famille ne disent rien de plus précis. */
export const LIBELLE_PAR_DEFAUT_2027 = "Repère";

/** Libellés français du type de fiche (types publics de `KbType`). Type absent d'ici : « Repère ». */
export const TYPE_FICHE_2027: Readonly<Record<string, string>> = {
  article: "Article",
  industry_use_case: "Exemple concret",
  case_study: "Cas concret",
  guide: "Guide",
  methodology: "Méthode",
  comparison: "Comparatif",
  faq: "Question fréquente",
  glossary_term: "Définition",
  tool_review: "Outils",
  tool_card: "Outils",
  automation_recipe: "Automatisation",
  roi_calculator_template: "ROI",
  implementation_playbook: "Méthode",
  secteur_brief: "Secteur",
  dept_brief: "Fonction",
  metier_brief: "Métier",
  competence_boost: "Compétence",
  fact: "Fiche chiffre",
};

/**
 * Nature d'une fiche importée (`prisma/seeds/content-gen/seed-kb-facts.ts`). L'import enregistre TOUTES ses fiches sous
 * le même type, `industry_use_case` : le type seul étiquetait « Exemple concret » un article de l'AI Act. La vraie nature
 * est dans l'identifiant du fait, repris par l'adresse (`kb-fact-ai-act-001-fr`). `null` : fiche non importée, son type
 * est juste. Les familles mêlées (audit, formation, coaching, mise en place, sites) restent des repères.
 */
export function familleFiche2027(
  type: string,
  slug: string,
): "reglement" | "chiffre" | "territoire" | "repere" | null {
  if (type !== "industry_use_case") return null;
  // Une seule lecture de l'identifiant d'un fait dans tout le site : `prefixeFait`.
  const famille = prefixeFait(slug);
  if (!famille) return null;
  if (famille === "ai-act") return "reglement";
  if (famille === "roi-ia") return "chiffre";
  if (famille === "ville") return "territoire";
  return "repere";
}

/**
 * Libellé d'une fiche. Fiche importée : sa famille visuelle (`familleVisuelle`, le même libellé que sa rubrique), sauf
 * la famille des chiffres qui garde « Fiche chiffre ». Autre fiche : son type.
 */
/** `defaut` : libellé d'un type absent de `TYPE_FICHE_2027` (la page de recherche écrit « Fiche »). */
export function libelleType2027(
  type: string,
  slug: string,
  defaut: string = LIBELLE_PAR_DEFAUT_2027,
): string {
  if (familleFiche2027(type, slug)) {
    const famille = familleVisuelle(slug, type);
    return famille.cle === "chiffre" ? "Fiche chiffre" : famille.libelle;
  }
  return TYPE_FICHE_2027[type] ?? defaut;
}

/** Nombre de fiches mises en avant en haut de la première page. */
export const NB_A_LIRE_EN_PREMIER = 5;

export const MENTION_IA_FICHE_2027 =
  "Fiche rédigée avec l’aide d’une IA générative, puis contrôlée avant publication.";
