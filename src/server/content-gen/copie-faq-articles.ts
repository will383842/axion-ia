/**
 * AUD-L17a — copie des questions de FAQ d'un article en pages à part (`content-qa-extract`).
 *
 * Arrêtée par défaut : ces pages reprenaient mot pour mot le texte de l'article (contenu en
 * double). La FAQ reste dans l'article (`faqJson`). `CONTENU_COPIE_FAQ_ARTICLES=true` rétablit
 * la copie pour les publications suivantes.
 */
export function copieFaqArticlesActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env.CONTENU_COPIE_FAQ_ARTICLES === "true";
}
