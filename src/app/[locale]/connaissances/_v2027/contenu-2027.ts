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

/** Libellés français du type de fiche (repris de l'ancienne page de fiche, sans changement). */
export const TYPE_FICHE_2027: Readonly<Record<string, string>> = {
  industry_use_case: "Exemple concret",
  case_study: "Cas concret",
  guide: "Guide",
  comparison: "Comparatif",
  faq: "Question fréquente",
  glossary_term: "Définition",
  tool_review: "Outils",
  automation_recipe: "Automatisation",
  roi_calculator_template: "ROI",
  implementation_playbook: "Méthode",
  secteur_brief: "Secteur",
  dept_brief: "Fonction",
  metier_brief: "Métier",
  competence_boost: "Compétence",
  fact: "Fiche chiffre",
};
export const libelleType2027 = (type: string): string => TYPE_FICHE_2027[type] ?? "Ressource";

/** Nombre de fiches mises en avant en haut de la première page. */
export const NB_A_LIRE_EN_PREMIER = 6;

export const MENTION_IA_FICHE_2027 =
  "Fiche rédigée avec l’aide d’une IA générative, puis relue avant publication.";
