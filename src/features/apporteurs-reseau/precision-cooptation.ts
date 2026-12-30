/**
 * Prime de présentation : ce qui distingue deux lignes au même nom et au même montant. `presenteId`
 * est la personne présentée ; égal à `apporteurId`, la ligne est celle de la personne présentée.
 * Module pur : les noms sont déjà lus par l'appelant, avec le même droit que ceux des bénéficiaires.
 */
export function precisionDeCooptation(
  prime: { apporteurId: string; presenteId: string | null },
  noms: ReadonlyMap<string, string>,
): string | null {
  if (!prime.presenteId) return null;
  if (prime.presenteId === prime.apporteurId) return "a été présenté(e)";
  return `a présenté ${noms.get(prime.presenteId) || "une autre personne"}`;
}
