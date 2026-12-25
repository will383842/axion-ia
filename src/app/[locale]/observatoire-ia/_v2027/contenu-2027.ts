/**
 * Textes v2027 de l'Observatoire. Aucun chiffre de résultat n'est écrit ici : parts, effectifs et dates sont LUS du
 * dernier relevé (snapshot). Seuls les nombres de questions, régions, secteurs et tailles viennent des constantes de l'étude.
 */
import {
  STUDY_COMPANY_SIZE_COUNT,
  STUDY_REGION_COUNT,
  STUDY_SECTOR_COUNT,
} from "@/content/observatoire/study";
import { BAROMETER_QUESTIONS } from "@/content/observatoire/questions";
import { DATE_MAJ_OBSERVATOIRE_2027 } from "@/content/dates-editoriales-pages";

/** Date montrée par `<time>` ET rendue au `dateModified` du JSON-LD : une seule source (`dates-editoriales-pages.ts`). */
export const MAJ_OBSERVATOIRE_2027 = DATE_MAJ_OBSERVATOIRE_2027;
export const NB_QUESTIONS = BAROMETER_QUESTIONS.length;

export const TITRE_OBSERVATOIRE_2027 = "Observatoire de l’IA en entreprise · Axion-IA.com";
export const DESCRIPTION_OBSERVATOIRE_2027 = `L’IA dans les entreprises françaises : ${NB_QUESTIONS} questions, résultats par taille, secteur et région, méthode, limites et données ouvertes.`;

export const BREF_OBSERVATOIRE_2027 = `L’Observatoire de l’IA dans les entreprises françaises est une étude en ligne d’Axion-IA.com : ${NB_QUESTIONS} questions posées à des dirigeants et décideurs. Les résultats se lisent par taille, secteur et région ; les données sont ouvertes sous licence CC BY 4.0, avec la méthode et ses limites.`;

export const CHIFFRES_ETUDE: ReadonlyArray<{ n: number; l: string }> = [
  { n: NB_QUESTIONS, l: "questions" },
  { n: STUDY_REGION_COUNT, l: "régions" },
  { n: STUDY_SECTOR_COUNT, l: "secteurs" },
  { n: STUDY_COMPANY_SIZE_COUNT, l: "tailles" },
];

/** Constats phares : titre court + phrase (la part, lue du relevé, s'affiche devant). */
export const PHARES_2027: Readonly<Record<string, { titre: string; phrase: string }>> = {
  competitors_use_ai: {
    titre: "Concurrents équipés",
    phrase: "pensent que leurs concurrents utilisent déjà l’IA",
  },
  no_formal_strategy: {
    titre: "Sans stratégie IA",
    phrase: "n’ont pas de stratégie IA formalisée",
  },
  rgpd_concern: {
    titre: "Inquiets pour leurs données",
    phrase: "se disent préoccupés par le RGPD et la souveraineté",
  },
  investment_intent: {
    titre: "Prêts à investir",
    phrase: "ont l’intention d’investir dans l’IA",
  },
};

export const TAILLES_2027: Readonly<Record<string, string>> = {
  TPE: "Très petites entreprises",
  PME: "Petites et moyennes",
  ETI: "Taille intermédiaire",
  GRANDE_ENTREPRISE: "Grandes entreprises",
};

export const METHODE_2027: ReadonlyArray<string> = [
  `Questionnaire en ligne, ${NB_QUESTIONS} questions`,
  "Dirigeants et décideurs d’entreprises françaises",
  "Sans nom ni e-mail",
  `${STUDY_REGION_COUNT} régions, ${STUDY_SECTOR_COUNT} secteurs, ${STUDY_COMPANY_SIZE_COUNT} tailles`,
];

export const LIMITES_2027: ReadonlyArray<string> = [
  "Répondants volontaires : l’échantillon n’est pas représentatif de toutes les entreprises.",
  "Ce sont des réponses déclarées, pas des mesures.",
  "Un petit segment dit peu : regardez le nombre de réponses avant de conclure.",
];

export const FAQ_OBSERVATOIRE_2027: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "Qu’est-ce que l’Observatoire de l’IA d’Axion-IA.com\u00a0?",
    r: `L’Observatoire est une étude en ligne d’Axion-IA.com sur l’usage de l’IA dans les entreprises françaises. Des dirigeants et décideurs répondent à ${NB_QUESTIONS} questions. Les résultats sont publiés par taille d’entreprise, secteur et région, avec la méthode et ses limites, et mis à jour au fil des réponses.`,
  },
  {
    q: "Comment les réponses sont-elles recueillies\u00a0?",
    r: `Par un questionnaire en ligne que chaque répondant remplit seul, en ${NB_QUESTIONS} questions. Il n’est demandé ni nom ni adresse e-mail. Les réponses alimentent des résultats agrégés : la page ne montre jamais une réponse individuelle, seulement des parts par taille, secteur et région.`,
  },
  {
    q: "Ces résultats représentent-ils toutes les entreprises françaises\u00a0?",
    r: "Non. Les répondants participent volontairement : l’échantillon n’est pas tiré au hasard et n’est pas redressé. Lisez ces résultats comme un baromètre des répondants, pas comme une mesure de toutes les entreprises. Le nombre de réponses est affiché à côté de chaque résultat.",
  },
  {
    q: "Puis-je citer ou réutiliser les données de l’Observatoire\u00a0?",
    r: "Oui. Les données sont publiées sous licence CC BY 4.0 : vous pouvez les citer et les réutiliser, à condition d’indiquer la source, « Observatoire Axion-IA.com 2026 — axion-ia.com ». Les résultats sont téléchargeables en CSV et en JSON depuis la page.",
  },
  {
    q: "Qui peut répondre à l’étude\u00a0?",
    r: `L’étude s’adresse aux dirigeants et aux décideurs d’entreprises françaises, de la très petite entreprise à la grande entreprise, dans tous les secteurs et dans les ${STUDY_REGION_COUNT} régions de métropole. Le questionnaire demande le rôle du répondant : les résultats peuvent ainsi être lus par profil.`,
  },
];
