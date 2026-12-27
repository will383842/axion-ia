/**
 * Lot 0-F : les écarts d'argent CONNUS entre ce que les écrans devraient montrer et ce qu'ils montrent.
 *
 * La comparaison est exacte : un écart nouveau fait rougir, et un écart corrigé aussi, tant que sa
 * ligne n'est pas retirée par le lot qui le corrige. On n'ajoute jamais une ligne pour faire taire un
 * test sans une référence et un lot.
 */
export interface EcartAttendu {
  /** Cas de `CAS_ARGENT`. */
  cas: string;
  ecran: "ancien" | "nouveau" | "console";
  critere: string;
  /** Numéro du constat (partie D du plan). */
  ref: string;
  /** Lot qui le corrige et retire la ligne. */
  lot: string;
  depuis: string;
  quoi: string;
}

export const ECARTS_ARGENT_ATTENDUS: readonly EcartAttendu[] = [];
