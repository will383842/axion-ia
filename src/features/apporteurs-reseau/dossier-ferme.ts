// Dossier d'apporteur FERMÉ (décision de Williams, 04/12/2026). Pur, sans accès base.
// États retenus : `refuse` (décision définitive de ne pas donner suite) et `resilie` (contrat
// terminé). Les autres états (dossier_en_cours, a_verifier, a_completer, signe) restent ouverts.
export const MESSAGE_DOSSIER_FERME = "Ce dossier est fermé : on ne peut plus y ajouter de pièce.";

const ETATS_FERMES: ReadonlyArray<string> = ["refuse", "resilie"];

export function dossierFerme(statut: string | null | undefined): boolean {
  return statut != null && ETATS_FERMES.includes(statut);
}

/**
 * Règle UNIQUE de dépôt (console, espace apporteur et `deposerPiece`) : `refuse` → aucun dépôt ;
 * `resilie` → SEULE l'attestation de vigilance URSSAF reste possible (décision de Williams,
 * 04/12/2026), car elle sert à payer les commissions encore dues après la résiliation.
 */
const PIECES_APRES_RESILIATION: ReadonlyArray<string> = ["vigilance"];

export function depotAutorise(statut: string | null | undefined, typePiece: string): boolean {
  if (statut === "resilie") return PIECES_APRES_RESILIATION.includes(typePiece);
  return !dossierFerme(statut);
}
