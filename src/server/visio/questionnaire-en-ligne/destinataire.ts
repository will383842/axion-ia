/**
 * QUI PEUT RECEVOIR l'accusé du questionnaire de cadrage (L5c) : une seule
 * règle, lue par le geste « Lien » (qui désigne la personne) et par l'envoi de
 * l'accusé (qui la relit) : une personne ACTIVE, de CE client, avec une adresse
 * NON effacée sur sa fiche.
 */

/** Les adresses utilisables d'une personne : jamais une adresse effacée. */
export const ADRESSES_UTILISABLES = {
  where: { effaceLe: null },
  orderBy: { ajouteeLe: "asc" },
  select: { email: true, nature: true },
} as const;

/** L'adresse professionnelle de préférence, sinon la plus ancienne ; `null` sinon. */
export function adresseDeLAccuse(
  adresses: ReadonlyArray<{ readonly email: string; readonly nature: string }>,
): string | null {
  return (adresses.find((a) => a.nature === "pro") ?? adresses[0])?.email ?? null;
}
