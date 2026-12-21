/**
 * C44 lot 2, décision R7 du propriétaire : la publication automatique des articles du BLOG n'est plus
 * retenue par la relecture humaine obligatoire (C2, origine plan 365, relectures minimales par type).
 * Seul le FOND bloque (preuves de faits, marque, interdits, prix). Les réseaux sociaux et les e-mails
 * ne sont pas concernés : ils gardent leurs 50 relectures.
 *
 * Interrupteur : champ `publicationAutoBlog` de la configuration `policies` (JSON existant de
 * `ContentGenConfig`, aucune migration), réglable dans la console (Contenu, Règles de publication).
 * ABSENT = allumé ; seul `false` explicite coupe la publication automatique du blog.
 * Module PUR.
 */

/** Types d'articles du blog (hors pages utilitaires). */
export const TYPES_BLOG_AUTO: ReadonlySet<string> = new Set([
  "blog_article",
  "blog_from_keywords",
  "blog_from_title",
  "blog_from_rss",
]);

export function estTypeBlogAuto(contentType: string): boolean {
  return TYPES_BLOG_AUTO.has(contentType);
}

export interface PolitiquesBlogAuto {
  readonly publicationAutoBlog?: boolean | undefined;
}

export function publicationAutoBlogActive(p: PolitiquesBlogAuto | null | undefined): boolean {
  return p?.publicationAutoBlog !== false;
}

/** Vrai si CE contenu peut se publier sans relecture humaine, le FOND restant contrôlé en aval. */
export function blogSansRelectureHumaine(
  contentType: string,
  p: PolitiquesBlogAuto | null | undefined,
): boolean {
  return estTypeBlogAuto(contentType) && publicationAutoBlogActive(p);
}
