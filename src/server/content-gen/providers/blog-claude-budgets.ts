/**
 * Budgets de sortie (max_tokens) du chemin blog Claude, source unique partagée par les
 * générateurs ET l'estimation du pire cas de l'essai.
 *
 * Pourquoi si grands : sur claude-sonnet-5-5 la réflexion (adaptative, active quand on
 * n'envoie pas `thinking`) compte dans max_tokens même si son texte n'est pas renvoyé.
 * Avec 2 600 jetons, tout le budget partait en réflexion : aucun texte, l'article échouait.
 * La limite de sortie du modèle est de 128 000 jetons ; l'appel est en flux, donc sans
 * garde-fou « streaming requis ».
 */
import { interrupteurBlogClaude } from "./blog-claude";
import { typeClaudeAutorise } from "./types-claude";

export const MAX_TOKENS_PLAN_CLAUDE = 12_000;
export const MAX_TOKENS_EXPANSION_CLAUDE = 16_000;
/** blog_from_rss : article plus court ; 8 000 jetons de sortie ≈ 0,08 $, sous le plafond de 0,10 $ du job. */
export const MAX_TOKENS_RSS_CLAUDE = 8_000;

/**
 * Marge minimale du chemin Claude : au moins 2,5 fois la taille de sortie attendue (la réflexion
 * du modèle compte dans max_tokens). Les valeurs `historique` ont été calibrées pour OpenAI,
 * où rien de tel n'existe : elles restent telles quelles quand Claude n'est pas actif.
 */
export const MARGE_JETONS_CLAUDE = 2.5;

/** Plafond de sortie d'un appel : `claude` si le chemin Claude est actif pour ce type, sinon `historique`. */
export function maxTokensChemin(
  contentType: string,
  historique: number,
  claude: number,
  surcharge?: number,
): number {
  const actif = interrupteurBlogClaude() && typeClaudeAutorise(contentType);
  if (!actif) return surcharge ?? historique;
  // Une surcharge de gabarit calibrée pour OpenAI ne doit jamais passer sous la marge Claude.
  return Math.max(surcharge ?? 0, claude);
}
