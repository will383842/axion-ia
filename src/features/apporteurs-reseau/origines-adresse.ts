/** D'où vient l'adresse d'une entreprise déclarée : le registre, le registre retouché, ou la saisie seule. */
export const ORIGINES_ADRESSE = ["registre", "modifiee", "saisie"] as const;
export type OrigineAdresse = (typeof ORIGINES_ADRESSE)[number];

/** Libellés console de l'origine de l'adresse d'une déclaration. */
export const LIBELLE_ORIGINE_ADRESSE: Record<string, string> = {
  registre: "reprise du registre",
  modifiee: "reprise du registre, corrigée par l'apporteur",
  saisie: "écrite par l'apporteur",
};
