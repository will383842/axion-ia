import {
  ALL_GLOSSARY_TERMS_EXTENDED,
  GLOSSARY_CATEGORY_LABELS,
  type GlossaryCategory,
} from "@/content/glossary-extension";

/** Ordre d'affichage des familles : du plus général au plus spécialisé (identique à l'ancienne page). */
export const ORDRE_CATEGORIES: readonly GlossaryCategory[] = [
  "foundational",
  "models",
  "rag",
  "agents",
  "usages",
  "security",
  "gouvernance",
  "evaluation",
  "infra",
  "visibilite",
];

export const TEINTES_FAMILLES: Readonly<Record<GlossaryCategory, string>> = {
  foundational: "gr-t-safran",
  models: "gr-t-mocha",
  rag: "gr-t-peche",
  agents: "gr-t-brique",
  usages: "gr-t-sable",
  security: "gr-t-mocha",
  gouvernance: "gr-t-peche",
  evaluation: "gr-t-safran",
  infra: "gr-t-mocha",
  visibilite: "gr-t-brique",
};

/** « Six mots pour commencer » : identifiants de termes ; les textes sont lus dans le glossaire de référence. */
export const MOTS_POUR_COMMENCER: readonly string[] = [
  "intelligence-artificielle",
  "ia-generative",
  "llm",
  "hallucination",
  "agent",
  "ai-act",
];

export const NB_TERMES = ALL_GLOSSARY_TERMS_EXTENDED.length;

export function groupesDeFamilles() {
  return ORDRE_CATEGORIES.map((cat) => ({
    cat,
    libelle: GLOSSARY_CATEGORY_LABELS[cat],
    termes: ALL_GLOSSARY_TERMS_EXTENDED.filter((t) => t.category === cat),
  })).filter((g) => g.termes.length > 0);
}

/** Pages liées en bas du hub (existent toutes : vérifié par test). Aucune valeur de prix. */
export const POUR_ALLER_PLUS_LOIN: ReadonlyArray<{ href: string; titre: string; appui: string }> = [
  {
    href: "/fr/faq",
    titre: "Questions fréquentes",
    appui: "Les questions que posent les dirigeants",
  },
  { href: "/fr/guide-ia", titre: "Guide IA entreprise", appui: "Par où commencer" },
  {
    href: "/fr/journee-ia",
    titre: "La Journée IA",
    appui: "Un audit le matin, une formation l’après-midi",
  },
  { href: "/fr/formations", titre: "Formations IA", appui: "Pour en parler avec vos équipes" },
];
