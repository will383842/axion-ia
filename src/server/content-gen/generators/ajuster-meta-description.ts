/**
 * Ajustement de la méta-description d'un article : au-dessus de 160 caractères, garde les phrases
 * ENTIÈRES du début tant que le résultat fait de 120 à 160 caractères. Sinon le texte est rendu tel
 * quel (la porte qualité accepte jusqu'à 175). Jamais de coupe au milieu d'une phrase, jamais de « … ».
 */

export const META_AJUSTEE_MIN = 120;
export const META_AJUSTEE_MAX = 160;

export function ajusterMetaDescription(meta: string): string {
  const entier = meta.trim();
  if (entier.length <= META_AJUSTEE_MAX) return meta;
  const fins = [...entier.matchAll(/[.!?](?=\s+\S)/gu)].map((m) => entier.slice(0, m.index + 1));
  const bon = fins.filter((t) => t.length >= META_AJUSTEE_MIN && t.length <= META_AJUSTEE_MAX);
  return bon.at(-1) ?? meta;
}
