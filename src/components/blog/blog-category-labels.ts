/**
 * Libellés de catégorie du blog alignés sur la NAVIGATION du site
 * (NOTE-SEO-GEO-HUB §6.3 : « la maquette suit la navigation »).
 *
 * ⚠️ On ne modifie PAS `BLOG_CATEGORY_LABELS` (category-mapper.ts) : ses valeurs
 * sont le miroir de `name_fr`/`name_en` en base (migration déjà appliquée), et
 * les renommer côté code sans migration désynchroniserait la page catégorie
 * (fiche HUB-2). Ici on ne touche qu'à l'AFFICHAGE du hub, slugs inchangés.
 */
export const LIBELLES_CATEGORIES_BLOG: Readonly<Record<string, string>> = {
  "blog-audits-ia": "Audit IA",
  "blog-formations-ia": "Formations IA",
  "blog-implementations-ia": "Implémentation IA",
  "blog-coaching-1-to-1": "Coaching IA",
  "blog-sites-web-augmentes": "Sites web IA",
};

/** Libellé de navigation d'une catégorie, ou le libellé de la donnée en repli. */
export function libelleCategorieBlog(
  slug: string | null | undefined,
  repli: string,
): string {
  if (!slug) return repli;
  return LIBELLES_CATEGORIES_BLOG[slug] ?? repli;
}
