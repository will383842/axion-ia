/**
 * Ancienne pagination du blog `?page=N` (N ≥ 2) → `/blog/page/N`, SANS recopier le paramètre `page`.
 *
 * Pourquoi dans le proxy et plus dans `next.config.ts` : une règle de redirection de la configuration
 * repasse la requête d'origine à la destination (la fusion « query d'origine, puis query de la destination »
 * ne retire rien) : `/fr/blog?page=2` partait vers `/fr/blog/page/2?page=2`, un doublon d'adresse.
 * La même règle utilisait `[2-9]\d*` (la classe porte sur le premier chiffre) : `?page=10` à `?page=19`
 * n'étaient jamais redirigées. Ici : tout entier ≥ 2 écrit sans zéro en tête.
 *
 * `?page=1` n'est pas redirigé : le hub sert déjà la page 1 avec sa canonique `/blog` (pas de boucle).
 * Les autres paramètres (utm…) sont conservés.
 */
export function cibleRedirectionPaginationBlog(
  pathname: string,
  searchParams: URLSearchParams,
): string | null {
  const m = /^\/(fr|en)\/blog\/?$/.exec(pathname);
  if (!m) return null;
  const page = searchParams.get("page");
  if (page === null || !/^[1-9]\d*$/.test(page) || Number(page) < 2) return null;
  const reste = new URLSearchParams();
  for (const [k, v] of searchParams) if (k !== "page") reste.append(k, v);
  const q = reste.toString();
  return `/${m[1]}/blog/page/${page}${q ? `?${q}` : ""}`;
}
