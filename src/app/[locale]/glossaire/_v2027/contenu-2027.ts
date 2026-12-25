import { FAQ_GLOBAL } from "@/content/transversal";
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
  foundational: "gr-tt-safran",
  models: "gr-tt-mocha",
  rag: "gr-tt-peche",
  agents: "gr-tt-brique",
  usages: "gr-tt-sable",
  security: "gr-tt-encre",
  gouvernance: "gr-tt-prune",
  evaluation: "gr-tt-safran2",
  infra: "gr-tt-mocha",
  visibilite: "gr-tt-brique",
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
    appui: `${FAQ_GLOBAL.length} réponses courtes`,
  },
  { href: "/fr/guide-ia", titre: "Guide IA entreprise", appui: "Par où commencer" },
  {
    href: "/fr/journee-ia",
    titre: "La Journée IA",
    appui: "Un audit le matin, une formation l’après-midi",
  },
  { href: "/fr/formations", titre: "Formations IA", appui: "Pour en parler avec vos équipes" },
];
