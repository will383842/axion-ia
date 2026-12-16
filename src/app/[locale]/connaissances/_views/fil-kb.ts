// Fil d'Ariane du hub `/connaissances`. Module pur, sans dépendance, testable seul.

/** Chemin canonique d'une page du hub (page 1 = `/connaissances`). */
export function kbPagePath(page: number): string {
  return page > 1 ? `/connaissances/page/${page}` : "/connaissances";
}

/**
 * Éléments du fil (sans « Accueil », ajouté par `<Breadcrumbs>`). En page N ≥ 2, le
 * dernier élément est la page elle-même, à son adresse canonique : le fil ne dit pas
 * que l'on est sur le hub quand on est sur la page 3.
 */
export function kbFilItems(page: number): Array<{ href: string; label: string }> {
  const hub = { href: "/connaissances", label: "Connaissances" };
  return page > 1 ? [hub, { href: kbPagePath(page), label: `Page ${page}` }] : [hub];
}
