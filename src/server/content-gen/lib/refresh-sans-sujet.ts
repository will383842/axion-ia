/**
 * Régénération en place sans sujet : arrêt AVANT le sélecteur de mot-clé et l'appel IA payant.
 * Un job `refreshArticleId` qui tirerait un nouveau mot-clé changerait le sujet sous la même URL.
 */

export const MESSAGE_REFRESH_SANS_SUJET =
  "Régénération arrêtée : aucun mot-clé fourni pour cet article, et le sélecteur n'est jamais utilisé pour une régénération (le sujet changerait). Aucune dépense.";

/** Vrai si le job est un refresh d'article (marqueur) ET n'a aucun mot-clé non vide. */
export function refreshSansSujet(
  contentType: string,
  inputPayload: Record<string, unknown>,
  motCle: string | undefined,
): boolean {
  if (contentType === "blog_from_rss") return false;
  const refresh =
    typeof inputPayload["refreshArticleId"] === "string" && inputPayload["refreshArticleId"] !== "";
  return refresh && !(typeof motCle === "string" && motCle.trim().length > 0);
}
