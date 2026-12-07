/**
 * H2 (exploration des robots, 2026-12) — pas de préchargement des liens vers `/appel`.
 *
 * Chaque <Link> visible déclenche, en production, une requête de données de navigation
 * (`?_rsc=`) vers sa cible. Les liens d'appel sont présents sur presque toutes les
 * pages (en-tête, pied, blocs) et la cible est la page de réservation, lourde et
 * dynamique : on ne la précharge pas. La navigation au clic est inchangée ; le
 * préchargement au survol reste actif (`prefetch={false}` ne le supprime pas).
 *
 * Renvoie `false` pour une cible `/appel` (avec ou sans préfixe de locale, avec ou
 * sans paramètres), sinon `undefined` (comportement par défaut de Next).
 * Les sous-pages `/appel/<type>` ne sont PAS concernées : segment entier.
 */
export function prefetchPourHref(href: unknown): false | undefined {
  const cible =
    typeof href === "string"
      ? href
      : typeof href === "object" && href !== null && "pathname" in href
        ? String((href as { pathname?: unknown }).pathname ?? "")
        : "";
  return /^(\/(fr|en))?\/(appel|book-a-call)(?:[?#]|$)/.test(cible) ? false : undefined;
}
