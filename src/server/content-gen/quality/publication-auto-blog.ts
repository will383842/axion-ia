/**
 * C44 lot 2, décision R7 du propriétaire : la publication automatique des articles du BLOG n'est plus
 * retenue par la relecture humaine obligatoire (C2, origine plan 365, relectures minimales par type).
 * Seul le FOND bloque (preuves de faits, marque, interdits, prix). Les réseaux sociaux et les e-mails
 * ne sont pas concernés : ils gardent leurs 50 relectures.
 *
 * Interrupteur : champ `publicationAutoBlog` de la configuration `policies` (JSON existant de
 * `ContentGenConfig`, aucune migration), réglable dans la console (Contenu, Règles de publication).
 * ÉTEINT par défaut (AUD-L6, 2026-12-23) : seul le booléen `true` allume. Réglage absent, vide, mal
 * écrit ou illisible = éteint (échec fermé).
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

/** Résultat de lecture de la configuration `policies` (voir `readContentGenConfigStricte`). */
export type LecturePolitiquesBlog =
  | { readonly lecture: "ok"; readonly valeur: unknown; readonly ligneAbsente: boolean }
  | { readonly lecture: "impossible" };

/**
 * Interrupteur du blog. ALLUMÉ seulement si : lecture possible ET ligne présente ET la clé
 * `publicationAutoBlog` vaut exactement le booléen `true`. ÉTEINT (relecture, échec fermé) pour tout le
 * reste : lecture impossible, ligne ou clé absente, configuration qui n'est pas un objet (null,
 * tableau, scalaire), `false`, `"true"`, `""`, `null`, `1`, ou toute autre valeur que `true`.
 */
export function publicationAutoBlogActive(lecture: LecturePolitiquesBlog): boolean {
  if (lecture.lecture !== "ok" || lecture.ligneAbsente) return false;
  const v = lecture.valeur;
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  return (v as Record<string, unknown>).publicationAutoBlog === true;
}

/** Vrai si CE contenu peut se publier sans relecture humaine, le FOND restant contrôlé en aval. */
export function blogSansRelectureHumaine(
  contentType: string,
  lecture: LecturePolitiquesBlog,
): boolean {
  return estTypeBlogAuto(contentType) && publicationAutoBlogActive(lecture);
}
