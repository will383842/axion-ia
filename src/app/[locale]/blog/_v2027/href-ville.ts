/**
 * Lien du complément « ville » du rendu 2027. `CorpsArticle2027` rend un `Link` de
 * `next/link` (pas celui de `@/i18n/navigation`) : le préfixe de langue doit donc être
 * écrit dans l'href, comme pour les autres liens du fichier. Ne sert QUE à ce complément.
 */
export function hrefVilleComplement(region: string, slug: string): string {
  return `/fr/implantations/${region}/${slug}`;
}
