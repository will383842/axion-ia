import type { StackCategoryId } from "@/content/stack-ia";

/**
 * Textes de la liste des outils IA v2027 (maquette `40-actualites-connaissances/maquette-stack-ia.html`).
 * Les outils eux-mêmes (nom, éditeur, famille) viennent de `@/content/stack-ia` ; ici : le cadre éditorial.
 * Aucun prix, aucun « combo » (comparaisons de marques à re-sourcer, FICHE-SEO).
 */
export const PATH_STACK_2027 = "/stack-ia";
export const DATE_MAJ_STACK_2027 = "2026-12-20";

export const TITRE_STACK_2027 = "Outils IA en entreprise : lesquels choisir ? · Axion-IA.com";
export const DESCRIPTION_STACK_2027 =
  "Quels outils IA choisir pour votre entreprise ? Une sélection par usage et, pour chaque outil, une fiche : ce qu’il fait, ses limites, quand s’en servir.";

export const BREF_STACK_2027 =
  "Axion-IA.com présente les outils IA par usage, sans partenariat commercial. Pour chacun, une fiche dit ce qu’il fait, ses limites et quand s’en servir, pour choisir selon vos tâches plutôt que selon la mode.";

/** Le verbe de chaque famille : on choisit par ce que l'on veut faire, pas par une marque. */
export const VERBE_FAMILLE: Record<StackCategoryId, string> = {
  think: "Penser",
  produce: "Produire",
  capture: "Capturer",
  build: "Construire",
  orchestrate: "Relier",
};

/** Ce que fait chaque outil, en une phrase de dirigeant. */
export const USAGE_OUTIL: Record<string, string> = {
  claude: "Réfléchir, rédiger, analyser.",
  chatgpt: "Rédiger, résumer, chercher.",
  "copilot-365": "Dans vos outils bureautiques.",
  midjourney: "Créer des images.",
  granola: "Prendre des notes de réunion.",
  perplexity: "Chercher avec des sources.",
  cursor: "Écrire du code assisté.",
  "claude-code": "Du code écrit par un assistant.",
  v0: "Des maquettes d’interface.",
  n8n: "Relier vos outils entre eux.",
  "vercel-ai-sdk": "Brancher l’IA dans une application.",
};

export const ECARTES_STACK_2027 = [
  "Les outils sans source ni limites claires.",
  "Les outils choisis pour une commission.",
  "Les outils qui exigent de tout changer chez vous.",
  "Les effets de mode sans usage précis.",
] as const;

export const FAQ_STACK_2027 = [
  {
    q: "Comment Axion-IA.com choisit-il ses outils ?",
    r: "Sur ce qui sert vraiment aux entreprises, sans aucun partenariat commercial. Chaque fiche dit ce que l’outil fait concrètement, ses limites et le moment où s’en servir, et rien n’est classé selon une commission.",
  },
  {
    q: "Faut-il tous les utiliser ?",
    r: "Non. On part de vos tâches, pas d’un outil. La plupart des entreprises avancent avec très peu d’outils, choisis pour un usage précis, que l’équipe maîtrise bien avant d’en ajouter un autre.",
  },
  {
    q: "Claude ou ChatGPT ?",
    r: "Les deux se valent sur de nombreuses tâches de texte. La fiche de chaque outil précise ses points forts et ses limites, pour que vous puissiez les comparer sur vos propres usages avant de décider.",
  },
  {
    q: "Les outils changent-ils souvent ?",
    r: "Oui, vite. Chaque fiche porte sa date de mise à jour, et la sélection est revue quand un outil évolue de façon notable. Ce qui compte pour vous reste la tâche à alléger, pas la version du moment.",
  },
] as const;
