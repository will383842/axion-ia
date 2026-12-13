/**
 * H3 (plan exploration robots) : une page `noindex` n'annonce pas sa version Markdown et la route
 * `/api/markdown/*` ne la sert pas (404). Sinon les robots d'IA et Google explorent pour rien des
 * milliers de versions Markdown de pages que le site refuse d'indexer (≈ 4 300 FAQ noindex).
 *
 * Pur : aucun import serveur, utilisable depuis les pages, les gabarits et la route.
 */

/** Paliers d'indexation, dans les deux écritures du dépôt (`tier-1-indexable` / `tier_1_indexable`). */
export function paliersIndexable(palier: string | null | undefined): boolean {
  return palier === "tier-1-indexable" || palier === "tier_1_indexable";
}

/** La page peut-elle annoncer `<link rel="alternate" type="text/markdown">` ? Seulement si elle est indexable. */
export function lienMarkdownAutorise(indexable: boolean): boolean {
  return indexable;
}
