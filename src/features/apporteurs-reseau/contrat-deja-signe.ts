/**
 * Contrat déjà signé : la MÊME règle pour l'écran (montrer la case d'antériorité du parrain) et pour
 * le serveur (l'exiger). Module pur.
 */
export const contratDejaSigne = (d: {
  statut: string;
  signeParApporteurAt: Date | string | null;
}): boolean => d.signeParApporteurAt != null || d.statut === "signe" || d.statut === "resilie";
