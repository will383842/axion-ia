/**
 * Totaux « dû » et « versé » d'un apporteur, d'après le statut de chaque commission.
 *
 * Module pur : c'est LA lecture de la liste des apporteurs et de la fiche, pour que les deux écrans
 * ne puissent pas diverger. « Dû » = `due` ou `en_attente_vigilance`. « Versé » = les lignes `versee`,
 * MOINS les reprises déduites : la même définition que « Mon activité » de l'espace apporteur
 * (`repriseDeduite` dans `stats-espace.ts`), hors taxes. Il peut être négatif.
 */
import { versementMensuelActif } from "./interrupteur-versement-mensuel";

/** La définition écrite à côté de « Versé » en console. */
export const DEFINITION_VERSE_CONSOLE =
  "Versé : total depuis le début, hors taxes, déductions faites.";

export interface CommissionTotalisable {
  statut: string;
  montantCents: number | null;
  // Obligatoires : une lecture qui les oublie rendrait un « Versé » brut sans que rien ne rougisse.
  activite: string;
  verseeAt: Date | null;
  releveMois: string | null;
}

const STATUTS_DUS: ReadonlyArray<string> = ["due", "en_attente_vigilance"];

const somme = (cs: ReadonlyArray<CommissionTotalisable>, ok: (statut: string) => boolean): number =>
  cs.filter((c) => ok(c.statut)).reduce((s, c) => s + (c.montantCents ?? 0), 0);

/** Imputée sur une autofacture ET soldée. La neutralisation d'une ligne jamais versée n'en est pas une. */
export const repriseDeduite = (c: Omit<CommissionTotalisable, "montantCents">): boolean =>
  c.statut === "reprise" &&
  c.activite !== "neutralisation" &&
  Boolean(c.releveMois) &&
  Boolean(c.verseeAt);

/**
 * Versement mensuel : une reprise déjà rattachée à une pièce et pas encore virée sera retenue sur
 * ce virement. Elle sort du « dû » pour que l'écran dise le montant qui partira.
 */
const repriseAttendue = (c: CommissionTotalisable): boolean =>
  c.statut === "reprise" && c.activite !== "neutralisation" && Boolean(c.releveMois) && !c.verseeAt;

export function totauxCommissions(cs: ReadonlyArray<CommissionTotalisable>): {
  commissionsDuesCents: number;
  commissionsVerseesCents: number;
} {
  return {
    commissionsDuesCents:
      somme(cs, (s) => STATUTS_DUS.includes(s)) -
      (versementMensuelActif()
        ? cs.filter(repriseAttendue).reduce((s, c) => s + Math.abs(c.montantCents ?? 0), 0)
        : 0),
    commissionsVerseesCents:
      somme(cs, (s) => s === "versee") -
      cs.filter(repriseDeduite).reduce((s, c) => s + Math.abs(c.montantCents ?? 0), 0),
  };
}
