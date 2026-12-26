/**
 * Les e-mails de la file dont le PDF est réservé : approuver, refuser ou régler leur envoi
 * automatique demande le droit d'ouvrir ce PDF (`peutOuvrirPiecePdf`). Module pur.
 */
import { peutOuvrirPiecePdf } from "@/server/qualiopi/documents/acces-piece";

export const GABARITS_A_PDF_RESERVE: readonly string[] = ["facture-envoi", "convention-envoi"];

export const PHRASE_GESTE_PIECE_PDF =
  "Approuver ou refuser cet e-mail est réservé à la direction (administrateurs), comme l'ouverture de son PDF.";
export const PHRASE_REGLAGE_PIECE_PDF =
  "Ce réglage touche l'envoi des factures et des conventions : il est réservé à la direction (administrateurs).";

/** Le réglage touche-t-il ces e-mails ? Une règle générale les touche si elle lève la relecture. */
export function reglageToucheUnPdfReserve(
  template: string | null,
  leveLaRelecture: boolean,
): boolean {
  return template === null ? leveLaRelecture : GABARITS_A_PDF_RESERVE.includes(template);
}

/** Approbation ou refus : phrase de refus, ou `null`. */
export function refusGestePiecePdf(
  template: string,
  role: string | null | undefined,
): string | null {
  if (!GABARITS_A_PDF_RESERVE.includes(template) || peutOuvrirPiecePdf(role)) return null;
  return PHRASE_GESTE_PIECE_PDF;
}

/** Poser ou retirer un réglage d'envoi : phrase de refus, ou `null`. */
export function refusReglagePiecePdf(
  template: string | null,
  leveLaRelecture: boolean,
  role: string | null | undefined,
): string | null {
  if (!reglageToucheUnPdfReserve(template, leveLaRelecture) || peutOuvrirPiecePdf(role)) {
    return null;
  }
  return PHRASE_REGLAGE_PIECE_PDF;
}
