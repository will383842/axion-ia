/**
 * Coordonnées d'une personne PRÉSENTÉE (un tiers) pour la console : e-mail et téléphone ne sont
 * montrés qu'aux rôles qui ouvrent le dossier d'un apporteur (`peutOuvrirDossierApporteur`),
 * comme sur la fiche ; un compte de consultation voit un libellé neutre.
 */

export const COORDONNEES_MASQUEES = "Réservé aux rôles autorisés";

/** « +33639981234 » ou « 0639981234 » → « 06 39 98 12 34 » ; autre numéro : tel quel. Affichage seulement. */
export function telephoneFrancaisLisible(brut: string): string {
  const t = brut.replace(/[\s.\-()]/g, "");
  const m = /^(?:\+33|0033)([1-9]\d{8})$/.exec(t) ?? /^0([1-9]\d{8})$/.exec(t);
  if (!m) return brut;
  return `0${m[1]}`.replace(/(\d{2})(?=\d)/g, "$1 ");
}

export function coordonneesAffichables(
  p: { personneEmail: string; personneTelephone: string | null },
  voitPii: boolean,
): string {
  if (!voitPii) return COORDONNEES_MASQUEES;
  return `${p.personneEmail}${p.personneTelephone ? ` · ${telephoneFrancaisLisible(p.personneTelephone)}` : ""}`;
}
