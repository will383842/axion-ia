/**
 * « Sites web avec IA » (sites web augmentés) : offre RETIRÉE du site public (décision du dirigeant du 22/12/2026).
 * Module PUR, sans import Node, lu par `proxy.ts`.
 *
 * Aucune adresse de l'ancienne offre ne répond 404 : la page mère, ses sous-pages (WordPress, Shopify,
 * assistant, recherche…) et ses pages par ville partent en redirection permanente (308) vers la mise en place
 * de la MÊME langue. Une adresse sans préfixe de langue part directement vers le français (un seul saut).
 */

/** Premier segment de l'ancienne offre, identique en français et en anglais. */
export const SEGMENT_SITES_WEB_RETIRE = "sites-web-augmentes";

/** Chemin (sans langue) de la page qui reprend le besoin : la mise en place. */
export const CIBLE_SITES_WEB_RETIRE = "/implementation";

/**
 * `/fr/sites-web-augmentes`, `/en/sites-web-augmentes/<sous-page>`, `/sites-web-augmentes/par-ville/<ville>`…
 * → `/<langue>/implementation`. Tout autre chemin : `null`.
 */
export function redirectionSitesWebRetire(pathname: string): string | null {
  const m = /^(?:\/(fr|en))?\/sites-web-augmentes(?:\/.*)?$/.exec(pathname);
  if (!m) return null;
  return `/${m[1] ?? "fr"}${CIBLE_SITES_WEB_RETIRE}`;
}
