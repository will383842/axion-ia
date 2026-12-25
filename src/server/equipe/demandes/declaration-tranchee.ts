/**
 * Une déclaration d'appel est-elle tranchée par l'équipe ? Module PUR (aucun import) : lu par l'émetteur
 * (`emetteurs-appel.ts`) et par le contrôle au départ du worker d'e-mails (`relecture-au-depart.ts`).
 *
 * L'OUVERTURE d'un examen pose déjà `controleAt` (avec `controle` = « doute ») : la date seule ne dit donc pas que la
 * décision est prise. Même valeur que `CONTROLE_EN_EXAMEN` (`appel-equipe.ts`), tenue par un test.
 */
export const CONTROLE_EXAMEN_OUVERT = "doute";

export function declarationTranchee(l: { controle: string; controleAt: Date | null }): boolean {
  return l.controleAt !== null && l.controle !== CONTROLE_EXAMEN_OUVERT;
}
