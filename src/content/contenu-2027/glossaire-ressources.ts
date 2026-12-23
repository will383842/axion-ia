/**
 * Surcouche `contenu-2027` de la famille Glossaire, Ressources, Baromètre (décision PC-D14, option b).
 *
 * Les textes partagés (glossaire de référence, baromètre, FAQ) restent INCHANGÉS dans leur source : l'ancienne
 * version des pages les lit toujours telle quelle, donc rien ne bouge avant la bascule. Seul le NOUVEAU corps lit
 * cette surcouche, par identifiant. Chaque ligne cite la décision du registre qui la motive.
 * Un test d'écart (`glossaire-ressources.spec.tsx`) vérifie que chaque clé existe dans la source et que la surcouche ne
 * change que ce qui est écrit ici.
 */

import { PAYANT_IMPACT } from "@/content/barometre-2027/donnees";
import { GLOSSARY_OFFERS, type GlossaryOffer } from "@/content/glossary-extension";

/** Libellé de l'offre « mise en place » : celui du registre de navigation (jamais « Implémentation IA »). */
export const LIBELLE_OFFRES_2027: Partial<Record<GlossaryOffer, string>> = {
  automatisations: "découvrez notre service de mise en place de l’IA",
};

export function offreFiche2027(offre: GlossaryOffer) {
  const base = GLOSSARY_OFFERS[offre];
  return { ...base, lien: LIBELLE_OFFRES_2027[offre] ?? base.lien };
}

/** Libellé d'une question de la FAQ liée à une fiche (surcouche par identifiant de FAQ). */
export const LIBELLES_FAQ_2027: Readonly<Record<string, string>> = {
  // Registre de navigation : jamais « obligatoire » ni « obligations » pour l'AI Act.
  "ai-act-2026": "AI Act : former vos équipes (article 4)",
};

/**
 * Remplacements de texte du baromètre, par fragment exact de la source (registre § 7 : « chiffre d'affaires »
 * écarté). Le chiffre lui-même n'est jamais touché.
 */
export const REMPLACEMENTS_BAROMETRE_2027: ReadonlyArray<readonly [string, string]> = [
  ["un gain de temps ou de chiffre d'affaires", "un gain de temps ou de résultat financier"],
];

export function payantImpact2027(): string[] {
  return PAYANT_IMPACT.map((p) =>
    REMPLACEMENTS_BAROMETRE_2027.reduce((t, [de, vers]) => t.replace(de, vers), p),
  );
}

/**
 * Méta-descriptions de fiche écrites à la main (lot éditorial, décision 2 de la présentation : à écrire à la main
 * plutôt que tirées de la définition). 120 à 155 caractères, ne finit jamais par « … ».
 *
 * Refonte GEO lot 3 (22/12/2026) : les 40 fiches dont la première phrase de définition dépasse 155 caractères
 * tombaient sur la forme de repli (« X : définition simple, exemple en entreprise et limites à connaître… »), la même
 * d'une fiche à l'autre. Chacune a maintenant sa description, tirée de SA définition (`glossary-extension`). Les
 * autres fiches gardent la description calculée depuis leur texte (`descriptionFiche2027`).
 */
export const METAS_FICHES_2027: Readonly<Record<string, string>> = {
  "intelligence-artificielle":
    "L’intelligence artificielle (IA) : des techniques qui permettent à un logiciel de comprendre un texte, reconnaître une image, prévoir ou rédiger.",
  "machine-learning":
    "L’apprentissage automatique (machine learning) : un programme apprend à partir d’exemples plutôt que de suivre des règles écrites une à une.",
  "deep-learning":
    "L’apprentissage profond (deep learning) : des réseaux de neurones à nombreuses couches qui apprennent seuls à partir de textes, d’images ou de sons.",
  "reseau-de-neurones":
    "Un réseau de neurones : un modèle mathématique fait de petites unités de calcul reliées entre elles, qui transforment des données en une réponse.",
  llm: "Un LLM, ou grand modèle de langage : une IA entraînée sur d’énormes quantités de textes pour comprendre une consigne et rédiger une réponse.",
  "prompt-engineering":
    "L’ingénierie de prompt : rédiger, tester et améliorer les consignes données à une IA pour obtenir des réponses plus fiables et mieux adaptées.",
  "system-prompt":
    "Le prompt système : la consigne de fond d’un assistant IA, écrite une fois par son concepteur, qui fixe son rôle, son ton et ses limites.",
  tokenization:
    "La tokenisation : l’étape qui découpe un texte en jetons avant qu’un modèle de langage le traite, selon un dictionnaire propre à chaque modèle.",
  quantification:
    "La quantification allège un modèle d’IA en réduisant la précision de ses nombres : il prend moins de mémoire et tourne sur un matériel modeste.",
  "chain-of-thought":
    "Le raisonnement pas à pas (chain of thought) : demander à un modèle de langage de détailler les étapes de sa réflexion avant de conclure.",
  "claude-anthropic":
    "Claude : la famille de modèles de langage conçue par Anthropic, utilisée pour la rédaction, l’analyse de documents longs et la programmation.",
  "open-source-open-weight":
    "Open source et poids ouverts : un modèle d’IA dont les paramètres sont publiés, que l’on peut installer et adapter soi-même selon sa licence.",
  "ia-souveraine":
    "L’IA souveraine : garder la maîtrise des modèles, des données et de l’hébergement, sans dépendre d’un fournisseur ni du droit d’un autre pays.",
  "edge-deployment":
    "L’IA embarquée (edge) s’exécute sur l’appareil qui capte l’information, téléphone, caméra ou machine d’atelier, et non dans un centre de données.",
  throughput:
    "Le débit d’un service d’IA : la quantité de travail qu’il traite dans un temps donné, par exemple le nombre de demandes ou de jetons par minute.",
  rag: "Le RAG retrouve d’abord les passages utiles dans les documents de l’entreprise, puis les fournit à un modèle de langage pour qu’il réponde.",
  embedding:
    "Un plongement (embedding) : une suite de nombres qui représente le sens d’un texte, d’une image ou d’un son, pour comparer des contenus proches.",
  "vector-database":
    "Une base vectorielle stocke des plongements numériques et retrouve vite les contenus dont le sens est le plus proche d’une question posée.",
  chunking:
    "Le découpage en extraits (chunking) : diviser de longs documents en morceaux pour les indexer et retrouver le passage utile à une question.",
  "hybrid-search":
    "La recherche hybride combine recherche par mots-clés et recherche par le sens, puis fusionne les résultats : précision de l’une, souplesse de l’autre.",
  mcp: "Le MCP (Model Context Protocol) : un standard ouvert qui relie un assistant IA à des outils et à des données externes, agenda, clients ou documents.",
  "multi-agent":
    "Un système multi-agents : plusieurs agents IA, chacun spécialisé dans un rôle, collaborent sur une tâche trop vaste ou trop variée pour un seul.",
  swarm:
    "Un essaim d’agents (swarm) : de nombreux agents IA travaillent en parallèle sur des parties indépendantes d’une tâche, puis leurs résultats sont réunis.",
  "human-in-the-loop":
    "L’humain dans la boucle : une personne vérifie, corrige ou valide ce que produit un système d’IA avant que cela ait des conséquences.",
  guardrails:
    "Les garde-fous (guardrails) : les règles et contrôles qui encadrent ce qu’une IA peut dire ou faire, sujets interdits, données masquées, validations.",
  "prompt-injection":
    "L’injection de prompt : une attaque qui glisse des instructions cachées dans un texte, un e-mail ou une page web pour détourner un assistant IA.",
  jailbreak:
    "Le jailbreak : formuler une demande de façon détournée pour faire sortir un modèle d’IA des limites fixées par son concepteur.",
  "opt-out-training":
    "Le refus d’entraînement (opt-out) : le réglage ou la clause qui interdit à un fournisseur d’IA d’entraîner ses modèles sur vos conversations.",
  "charte-ia":
    "Une charte d’usage de l’IA : un document court qui fixe les règles des équipes, outils autorisés, données interdites, vérification des résultats.",
  hypertrucage:
    "Un hypertrucage (deepfake) : un contenu audio, vidéo ou photo créé ou modifié par IA pour faire croire qu’une personne a dit ou fait quelque chose.",
  "eval-suite":
    "Un jeu de tests d’évaluation : des questions et des résultats attendus, tirés du travail réel, pour mesurer la qualité d’un système d’IA.",
  "golden-dataset":
    "Un jeu de référence (golden dataset) : des cas vérifiés par des personnes compétentes, qui servent d’étalon pour évaluer un système d’IA.",
  "ab-test-llm":
    "Le test A/B d’un système d’IA : faire fonctionner deux versions, deux consignes ou deux modèles, sur les mêmes cas pour savoir laquelle fait mieux.",
  "llm-as-judge":
    "Le modèle évaluateur (LLM-as-judge) : un second modèle de langage note les réponses d’un premier système d’IA selon des critères donnés.",
  "benchmark-mmlu":
    "Un benchmark : un test standardisé et publié, comme MMLU, qui compare les capacités de différents modèles d’IA sur une même épreuve.",
  "regression-test-llm":
    "Un test de non-régression vérifie, après chaque modification d’un système d’IA, qu’il répond toujours correctement aux cas qui fonctionnaient.",
  poc: "Une preuve de concept (POC) : un essai à petite échelle, limité dans le temps, pour vérifier qu’un usage de l’IA fonctionne dans l’entreprise.",
  workflow:
    "Un flux de travail (workflow) : la suite ordonnée d’étapes, avec leurs responsables et leurs conditions, par laquelle passe une tâche à mener.",
  chatbot:
    "Un chatbot : un programme qui dialogue par écrit, parfois à l’oral, pour répondre aux questions sur un site web, une messagerie ou un téléphone.",
  "synthese-vocale":
    "La synthèse vocale : la production automatique d’une voix parlée à partir d’un texte écrit, avec le rythme et l’intonation d’une voix humaine.",
};
