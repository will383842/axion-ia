/**
 * Ajustement de la méta-description d'un article. La colonne `article_translations.meta_description`
 * est un VARCHAR(160) : au-dessus de 160 caractères, l'écriture en base échouerait. Le texte est donc
 * ramené à 160 au plus : phrases ENTIÈRES du début tant que le résultat fait de 110 à 160 caractères,
 * sinon coupe à la fin d'un mot avec « … ». Jamais de coupe au milieu d'un mot.
 */

export const META_AJUSTEE_MIN = 110;
export const META_AJUSTEE_MAX = 160;

export function ajusterMetaDescription(meta: string): string {
  const entier = meta.trim();
  if (entier.length <= META_AJUSTEE_MAX) return meta;
  const fins = [...entier.matchAll(/[.!?](?=\s+\S)/gu)].map((m) => entier.slice(0, m.index + 1));
  const bon = fins.filter((t) => t.length >= META_AJUSTEE_MIN && t.length <= META_AJUSTEE_MAX);
  if (bon.length > 0) return bon[bon.length - 1] as string;
  const tranche = entier.slice(0, META_AJUSTEE_MAX - 1);
  const espace = tranche.lastIndexOf(" ");
  const coupe = espace >= META_AJUSTEE_MIN ? tranche.slice(0, espace) : tranche;
  return `${coupe.replace(/[\s.,;:!?…-]+$/u, "")}…`;
}
