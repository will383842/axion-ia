/**
 * Décision du propriétaire (2026-12-13) : « il faut que ça indexe ». Tout article de blog publié
 * AUTOMATIQUEMENT (sans humain) naît indexable SEULEMENT si la vérification des faits ET la porte
 * qualité ont réussi. Les actualités RSS restent en tier 2.
 *
 * Module PUR. Échec fermé. Calculé côté serveur, au moment de publier, depuis la sortie générée
 * par le serveur (`outputJsonRaw`) et le verdict de la porte rendu à l'instant : JAMAIS depuis
 * l'entrée du job (`inputPayload` n'est même pas un paramètre). Les barrières d'affichage
 * (note >= 70, BARRIERE_NOTE_DEPUIS, ressemblance) restent appliquées ailleurs, inchangées.
 */

import { extractClaims, MAX_CLAIMS_PER_ARTICLE } from "../fact-check/claims-extractor";
import {
  factCheckClaudeActif,
  factCheckClaudePasse,
} from "../fact-check/fact-check-claude-drapeau";
import { texteVerifie, verifierPorteSansTolerance } from "../plan-365/publication-auto";
import type { IssuePointFinal } from "../porte-qualite/point-final";

const TYPES_ARTICLE: ReadonlySet<string> = new Set([
  "blog_article",
  "blog_from_keywords",
  "blog_from_title",
]);

export function doubleConditionArticleVerifiee(args: {
  readonly contentType: string;
  readonly output: unknown;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly porte: IssuePointFinal;
  readonly reviewedBy: string | null | undefined;
  readonly existingArticle: boolean;
}): boolean {
  if (typeof args.reviewedBy === "string" && args.reviewedBy.trim().length > 0) return false;
  if (args.existingArticle) return false;
  // Liste blanche : seuls les articles de blog écrits par Claude (jamais RSS, jamais un autre type,
  // même si CONTENT_GEN_CLAUDE_TYPES vaut « tous »).
  if (!TYPES_ARTICLE.has(args.contentType)) return false;
  if (!factCheckClaudeActif(args.contentType, args.env)) return false;
  if (!factCheckClaudePasse(args.output)) return false;
  const nb = extractClaims(texteVerifie(args.output)).length;
  if (nb <= 0 || nb >= MAX_CLAIMS_PER_ARTICLE) return false;
  return verifierPorteSansTolerance(args.porte).autorise;
}
