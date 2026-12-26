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

const e = (
  cas: string,
  ecran: EcartAttendu["ecran"],
  critere: string,
  ref: string,
  lot: string,
  quoi: string,
): EcartAttendu => ({ cas, ecran, critere, ref, lot, depuis: "2026-12-26", quoi });

export const ECARTS_ARGENT_ATTENDUS: readonly EcartAttendu[] = [
  e(
    "examen",
    "nouveau",
    "aucun-delai-promis",
    "A-04",
    "3-D",
    "La phrase de vérification de la ligne en examen annonce « au plus tard le … ».",
  ),
  e(
    "prime_challenges_eteints",
    "nouveau",
    "lignes",
    "A-06",
    "3-E",
    "Challenges éteints : le virement s'affiche, la ligne de la prime est cachée.",
  ),
  e(
    "avoir",
    "nouveau",
    "regle-remboursement",
    "A-07",
    "3-E",
    "La règle des commissions en cas de remboursement n'est pas écrite.",
  ),
  e(
    "liste_coupee",
    "nouveau",
    "liste-coupee-annoncee",
    "A-08",
    "3-E",
    "La liste coupée n'est pas annoncée.",
  ),
  e(
    "reprise_apres_versement",
    "console",
    "verse",
    "A-10",
    "6-G",
    "« Versé (HT) » de la fiche ne déduit pas la reprise.",
  ),
  e(
    "avoir_verse",
    "console",
    "verse",
    "A-10",
    "6-G",
    "« Versé (HT) » de la fiche ne déduit pas la reprise.",
  ),
  e(
    "liste_coupee",
    "nouveau",
    "accueil-ne-dit-pas-aucun",
    "X-06",
    "2-C",
    "L'accueil dit qu'aucun virement n'est prévu alors que la liste est coupée.",
  ),
];
