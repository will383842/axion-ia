/**
 * Totaux « dû » et « versé » d'un apporteur, d'après le statut de chaque commission.
 *
 * Module pur : c'est LA lecture de la liste des apporteurs et de la fiche, pour que les deux écrans
 * ne puissent pas diverger. La règle de statut n'est pas ici une règle nouvelle : « dû » = `due` ou
 * `en_attente_vigilance`, « versé » = `versee`, comme la liste le faisait avant ce module.
 */
export interface CommissionTotalisable {
  statut: string;
  montantCents: number | null;
}

const STATUTS_DUS: ReadonlyArray<string> = ["due", "en_attente_vigilance"];

const somme = (cs: ReadonlyArray<CommissionTotalisable>, ok: (statut: string) => boolean): number =>
  cs.filter((c) => ok(c.statut)).reduce((s, c) => s + (c.montantCents ?? 0), 0);

export function totauxCommissions(cs: ReadonlyArray<CommissionTotalisable>): {
  commissionsDuesCents: number;
  commissionsVerseesCents: number;
} {
  return {
    commissionsDuesCents: somme(cs, (s) => STATUTS_DUS.includes(s)),
    commissionsVerseesCents: somme(cs, (s) => s === "versee"),
  };
}
