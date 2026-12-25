/**
 * Conformité d'une adresse de l'inventaire (V2-4) : le code Google (`dernierCode`, canonique, cf.
 * `motifs/codes.ts`) est-il celui qu'on attend (`etatAttendu`) ? PUR, partagé par l'inspection hors liste
 * (K4, stratification) et la lecture unique de l'inventaire (K6, « écarts ») : UNE seule définition.
 *
 * Une adresse jamais inspectée (code nul) ou « à classer » n'est NI conforme NI en écart : on ne sait pas.
 */
import type { EtatAttendu } from "./familles";

/** Codes de motif de Google qui confirment chaque état attendu. */
export const CODES_CONFORMES: Readonly<Record<EtatAttendu, readonly string[]>> = {
  indexable: ["indexe"],
  redirection: ["redirection"],
  noindex_voulu: ["noindex"],
  bloquee_voulue: ["robots_txt"],
  canonique_ailleurs: ["canonique_ok", "doublon_canonique_google"],
  introuvable_voulue: ["introuvable_404"],
  a_classer: [],
};

export function estConforme(etatAttendu: string, dernierCode: string | null): boolean {
  if (dernierCode === null) return false;
  const codes = (CODES_CONFORMES as Readonly<Record<string, readonly string[]>>)[etatAttendu];
  return codes !== undefined && codes.includes(dernierCode);
}

/** Écart : Google a répondu, on savait ce qu'on attendait, et ce n'est pas cela. */
export function estEcart(etatAttendu: string, dernierCode: string | null): boolean {
  if (dernierCode === null || etatAttendu === "a_classer") return false;
  if (!(etatAttendu in CODES_CONFORMES)) return false;
  return !estConforme(etatAttendu, dernierCode);
}

/**
 * La page est-elle VOULUE dans l'index ? Deux relevés quotidiens la disent : l'inventaire (`etatAttendu`)
 * et la route (`SiteRoute.isIndexable`). Un seul « non » suffit ; ni l'un ni l'autre ne dit « oui » : non.
 */
export function estVoulueDansIndex(
  etatAttendu: string | null | undefined,
  isIndexable: boolean | null | undefined,
): boolean {
  if (isIndexable === false) return false;
  if (etatAttendu == null || etatAttendu === "a_classer") return isIndexable === true;
  return etatAttendu === "indexable";
}
