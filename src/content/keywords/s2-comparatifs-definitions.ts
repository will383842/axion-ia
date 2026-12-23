/** SUJ-S2 : mots-clés comparatifs et « qu'est-ce que ». Amorcés seulement si `SUJETS_MOTCLE_PAR_TYPE_ENABLED`. */
import type { KeywordSeed, KeywordModule, KeywordCible, KeywordIntent } from "./types";

const URL_PAR_MODULE: Partial<Record<KeywordModule, string>> = {
  audit: "/fr/audit",
  "interventions-formations": "/fr/formations",
  implementation: "/fr/implementation",
};

type Ligne = readonly [string, KeywordModule, KeywordCible, KeywordIntent];

const LIGNES: ReadonlyArray<Ligne> = [
  ["audit IA ou formation IA : par quoi commencer en PME", "audit", "pme", "comparatif"],
  ["audit IA interne ou externe pour une TPE", "audit", "tpe", "comparatif"],
  [
    "formation IA sur site ou à distance pour une PME",
    "interventions-formations",
    "pme",
    "comparatif",
  ],
  [
    "formation IA générique ou formation sur vos dossiers",
    "interventions-formations",
    "pme",
    "comparatif",
  ],
  [
    "ChatGPT ou Copilot pour une PME : comment choisir",
    "interventions-formations",
    "pme",
    "comparatif",
  ],
  [
    "ChatGPT ou Claude pour une association",
    "interventions-formations",
    "association-professionnelle",
    "comparatif",
  ],
  ["automatisation ou assistant IA pour une TPE", "implementation", "tpe", "comparatif"],
  ["logiciel IA sur étagère ou solution sur mesure en PME", "implementation", "pme", "comparatif"],
  [
    "IA générative ou automatisation classique en collectivité",
    "implementation",
    "collectivite-mairie",
    "comparatif",
  ],
  ["qu'est-ce qu'un audit IA en entreprise", "audit", "pme", "informationnel"],
  ["qu'est-ce qu'un agent IA pour une PME", "implementation", "pme", "informationnel"],
  [
    "qu'est-ce que l'IA générative pour une TPE",
    "interventions-formations",
    "tpe",
    "informationnel",
  ],
  [
    "qu'est-ce que l'AI Act pour une association",
    "interventions-formations",
    "association-professionnelle",
    "informationnel",
  ],
  [
    "qu'est-ce qu'un prompt ChatGPT en entreprise",
    "interventions-formations",
    "toutes-cibles",
    "informationnel",
  ],
  [
    "qu'est-ce que l'automatisation par IA en collectivité",
    "implementation",
    "collectivite-mairie",
    "informationnel",
  ],
];

export const KW_S2_COMPARATIFS_DEFINITIONS: readonly KeywordSeed[] = LIGNES.map(
  ([keyword, module, cible, intent]) => ({
    keyword,
    module,
    cible,
    intent,
    priorite: 2,
    niveau: 3,
    urlCible: URL_PAR_MODULE[module] ?? "/fr/audit",
  }),
);
