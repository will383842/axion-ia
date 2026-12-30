// Lecture de ?fait=, ?refus=, ?demande= au retour d'une action de la carte « appel réel ». Pur.
// Tout ce qui n'est pas une valeur connue, sous forme de texte unique, est ignoré (code inconnu, tableau, nom
// d'objet comme « toString »). Le résultat ne s'affiche que sur la bonne demande et s'il colle à l'état lu.
import { bandeauResultat, type VueAppel } from "./appel-vue";
import { estCodeGeste, type CodeGeste } from "../retour-geste";
import { estCodeFait, estCodeRefusPage, type ResultatCarte } from "./contrat-appel";

type Valeur = string | string[] | undefined;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ResultatLu {
  /** Vide pour un geste qui ne porte sur aucune demande (case de rappel). */
  demandeId: string;
  resultat: ResultatCarte;
  /** Retour d'un geste hors carte « appel réel » (`?geste=`). */
  geste?: CodeGeste;
}

/** Valeur propre et unique d'un paramètre : jamais un tableau, jamais un membre hérité. */
function unique(
  params: Readonly<Record<string, Valeur>> | null | undefined,
  nom: string,
): string | null {
  if (!params || typeof params !== "object" || !Object.hasOwn(params, nom)) return null;
  const v = params[nom];
  return typeof v === "string" ? v : null;
}

export function lireResultat(
  params: Readonly<Record<string, Valeur>> | null | undefined,
): ResultatLu | null {
  const demandeId = unique(params, "demande");
  const geste = unique(params, "geste");
  if (geste !== null) {
    if (!estCodeGeste(geste)) return null;
    if (geste === "rappel_enregistre" || geste === "rappel_echec") {
      return { demandeId: "", resultat: null, geste };
    }
    return demandeId && UUID.test(demandeId) ? { demandeId, resultat: null, geste } : null;
  }
  if (!demandeId || !UUID.test(demandeId)) return null;
  const fait = unique(params, "fait");
  const refus = unique(params, "refus");
  if (fait !== null && refus !== null) return null; // ambigu : rien
  if (fait !== null && estCodeFait(fait)) return { demandeId, resultat: { fait } };
  if (refus !== null && estCodeRefusPage(refus)) return { demandeId, resultat: { refus } };
  return null;
}

/** Le résultat à passer à la carte de `demandeId` : `null` si autre demande ou incohérent avec l'état lu. */
export function resultatPourCarte(
  lu: ResultatLu | null,
  demandeId: string,
  vue: VueAppel,
): ResultatCarte {
  if (!lu?.resultat || lu.demandeId.toLowerCase() !== demandeId.toLowerCase()) return null;
  return bandeauResultat(lu.resultat, vue) ? lu.resultat : null;
}
