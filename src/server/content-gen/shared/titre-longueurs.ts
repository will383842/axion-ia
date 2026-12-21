/**
 * Longueurs de titre de la règle unique et refus du H1 imposé. Module PUR et LÉGER (aucun import) :
 * les actions serveur le chargent sans tirer le registre des générateurs. `titre-unique` le réexporte.
 */

export const LONGUEUR_TITRE = {
  /** metaTitle, sans la marque. */
  metaTitle: { min: 38, max: 45 },
  /** H1 (« title »). */
  h1: { min: 45, max: 70 },
  /** Titre affiché en SERP, marque comprise. */
  titleAffiche: { max: 60 },
} as const;

/**
 * `blog_from_title` : le titre saisi EST le H1 de la page, imposé tel quel (jamais coupé ni
 * reformulé). Hors de 45-70 caractères, la porte (B11) retiendrait l'article : on refuse dès la
 * mise en file, avec un message lisible. `null` = accepté (autre type, ou titre conforme).
 */
export function refuserH1Impose(
  contentType: string,
  titre: string | null | undefined,
): string | null {
  if (contentType !== "blog_from_title") return null;
  const t = (titre ?? "").trim();
  if (!t) return null;
  const { min, max } = LONGUEUR_TITRE.h1;
  if (t.length >= min && t.length <= max) return null;
  return `Le titre imposé fait ${t.length} caractères : il en faut de ${min} à ${max}. Il sert de titre (H1) tel quel, il n'est jamais coupé : reformule-le en une phrase entière.`;
}
