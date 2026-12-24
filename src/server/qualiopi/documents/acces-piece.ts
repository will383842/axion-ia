/**
 * Qui peut ouvrir le PDF d'une pièce (devis, aperçu, exemplaire signé) ? Module pur.
 * Même règle que les routes documents/[id], devis/[id]/apercu, pieces/[id]/exemplaire-signe.
 */

export const ROLES_PIECE_PDF = ["super_admin", "admin"] as const;

export function peutOuvrirPiecePdf(role: string | null | undefined): boolean {
  return typeof role === "string" && (ROLES_PIECE_PDF as readonly string[]).includes(role);
}

/**
 * Où sont rangés les PDF Qualiopi qui portent des données de client : les pièces du registre
 * (`documents/…`, exemplaires signés et scans compris) et l'accord d'un OPCO (`opco-suivi/…`).
 * Les CGV, publiques, n'en sont pas. Toute autre pièce jointe garde la règle de la console.
 */
function estPdfQualiopi(cle: string): boolean {
  if (cle.startsWith("documents/cgv/")) return false;
  return cle.startsWith("documents/") || cle.startsWith("opco-suivi/");
}

/** Ce rôle peut-il ouvrir cette pièce jointe d'e-mail ? Même règle à l'aperçu et à la route. */
export function peutOuvrirPieceJointe(
  role: string | null | undefined,
  piece: { r2Key: string },
): boolean {
  return !estPdfQualiopi(piece.r2Key) || peutOuvrirPiecePdf(role);
}
