/**
 * Registre unique (P-autonomie-8) : `SeoModification` garde aussi des lignes qui ne sont PAS la
 * modification d'une page. Elles ne partent pas à IndexNow, n'offrent pas « annuler » et n'entrent
 * dans la mesure d'aucune page. Module PUR. Une colonne vide veut dire « inconnu ».
 */
export const CIBLES_HORS_PAGE = ["pr", "gabarit"] as const;

export const estModificationDePage = (cibleType: string | undefined): boolean =>
  !(CIBLES_HORS_PAGE as ReadonlyArray<string>).includes(cibleType ?? "");
