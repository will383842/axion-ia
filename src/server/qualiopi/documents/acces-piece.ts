/**
 * Qui peut ouvrir un PDF Qualiopi, ou une pièce jointe d'e-mail ? Module pur.
 * `peutOuvrirPiecePdf` : même règle que les routes documents/[id], devis/[id]/apercu,
 * pieces/[id]/exemplaire-signe.
 */

import {
  peutConsulter,
  peutEngager,
  peutLireContratEtPiecesApporteur,
} from "@/server/auth/habilitations";

export const ROLES_PIECE_PDF = ["super_admin", "admin"] as const;

export function peutOuvrirPiecePdf(role: string | null | undefined): boolean {
  return typeof role === "string" && (ROLES_PIECE_PDF as readonly string[]).includes(role);
}

/** Pièces génériques : tout rôle de la console les ouvre. */
const PREFIXES_OUVERTS_A_LA_CONSOLE = ["documents/cgv/", "supports-client/"] as const;

/** Le contrat signé par l'apporteur seul (`cleContratApporteur`). */
const CONTRAT_APPORTEUR = /^apporteurs\/[^/]+\/contrat-v2-apporteur-/;

/**
 * Ce rôle peut-il ouvrir cette pièce jointe d'e-mail ? Même règle à l'aperçu et à la route.
 * Refus par défaut : ce qui n'est pas nommé ci-dessous est réservé à super_admin et admin.
 *
 * - pièces génériques (liste ci-dessus) : tout rôle de la console ;
 * - autofactures, avoirs et relevés d'apporteur : acte `facturer` ;
 * - contrat contresigné et contrat signé par l'apporteur : lecture du contrat
 *   (`peutLireContratEtPiecesApporteur`) ;
 * - autres pièces sous `apporteurs/` (avenants, leur contrat et leur preuve) : `contresigner` ;
 * - tout le reste (PDF Qualiopi, OPCO, agenda, documents remis aux apporteurs, dont la fiche des
 *   commissions porte des montants, préfixe inconnu) : super_admin et admin.
 */
export function peutOuvrirPieceJointe(
  role: string | null | undefined,
  piece: { r2Key: string },
): boolean {
  const cle = piece.r2Key;
  if (PREFIXES_OUVERTS_A_LA_CONSOLE.some((p) => cle.startsWith(p))) return peutConsulter(role);
  if (cle.startsWith("apporteurs/autofactures/") || cle.startsWith("apporteurs/releves/")) {
    return peutEngager(role, "facturer");
  }
  if (cle.startsWith("contrats-signes/apporteurs/") || CONTRAT_APPORTEUR.test(cle)) {
    return peutLireContratEtPiecesApporteur(role);
  }
  if (cle.startsWith("apporteurs/")) return peutEngager(role, "contresigner");
  return peutOuvrirPiecePdf(role);
}
