/**
 * Citations d'un article, telles qu'on les affiche : une adresse recopiée depuis du Markdown peut
 * finir par un accent grave (brut ou encodé `%60`). On nettoie à la lecture, sans toucher à
 * l'article.
 */
const FIN_PARASITE = /(?:`|%60|\s)+$/i;

export function nettoyerCitations<T extends { readonly url: string; readonly name: string }>(
  citations: ReadonlyArray<T>,
): T[] {
  return citations.map((c) => ({
    ...c,
    url: c.url.replace(FIN_PARASITE, ""),
    name: c.name.replace(FIN_PARASITE, ""),
  }));
}
