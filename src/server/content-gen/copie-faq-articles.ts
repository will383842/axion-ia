/**
 * AUD-L17a — copie des questions de FAQ d'un article en pages à part (`content-qa-extract`).
 *
 * Livré éteint : sans réglage, la copie continue. `CONTENU_SANS_COPIE_FAQ_V1=true` l'arrête pour
 * les publications suivantes ; la FAQ reste alors seulement dans l'article (`faqJson`).
 */
export function sansCopieFaqArticles(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env.CONTENU_SANS_COPIE_FAQ_V1 === "true";
}
