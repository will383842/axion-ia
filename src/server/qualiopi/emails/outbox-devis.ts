/**
 * Les e-mails de la corbeille qui exigent, en plus des droits de la file, l'accès aux échanges
 * du dossier client (B3-S1, I2-3) : les devis, la remise d'un exemplaire signé et le suivi d'un
 * rendez-vous (texte tiré du compte rendu). Une seule règle pour l'aperçu, l'approbation, le
 * refus et les réglages d'envoi.
 * Module pur.
 */
import { CLE_MARQUEUR } from "@/server/qualiopi/documents/signature/lien-a-l-envoi";

/** Devis, montants ou pièce du client : gardés. */
export const GABARITS_EMAIL_DEVIS: readonly string[] = [
  "devis-envoi",
  "relance-devis-client",
  // Toujours mis en file « à valider », sans marqueur : montants et PDF du devis signé.
  "devis-commande-confirmation",
];

/**
 * Gabarits « devis » laissés à la règle de la file, avec la raison. Tout nouveau nom « devis »
 * doit entrer dans l'une des deux listes (`outbox-devis.spec.ts`).
 */
export const GABARITS_DEVIS_SANS_GARDE: Readonly<Record<string, string>> = {
  "devis-code-signature": "un numéro de devis et un code, masqué à l'aperçu : aucun montant",
  "devis-signe-a-contresigner": "notification interne : numéro du devis seulement",
};

export type EchangesExigesPar = "devis" | "suivi-rendez-vous" | "exemplaire-signe";

/** Comment un refus nomme l'e-mail gardé. */
export const NATURE_EMAIL_GARDE: Readonly<Record<EchangesExigesPar, string>> = {
  devis: "de devis",
  "suivi-rendez-vous": "de suivi de rendez-vous",
  "exemplaire-signe": "de remise d'un exemplaire signé",
};

function commeObjet(payload: unknown): Record<string, unknown> {
  return payload !== null && typeof payload === "object" && !Array.isArray(payload)
    ? (payload as Record<string, unknown>)
    : {};
}

/** Pourquoi cet e-mail exige l'accès aux échanges ; `null` s'il ne l'exige pas. */
export function echangesExigesPar(template: string, payload: unknown): EchangesExigesPar | null {
  // Envoi, renvoi ou relance d'un devis : reconnu au gabarit ou au marqueur de lien.
  if (GABARITS_EMAIL_DEVIS.includes(template) || commeObjet(payload)[CLE_MARQUEUR] !== undefined) {
    return "devis";
  }
  // La pièce signée du client : gabarit entier, quelle que soit la pièce.
  if (template === "piece-exemplaire-signe") return "exemplaire-signe";
  return template === "visio-email-suivi" ? "suivi-rendez-vous" : null;
}
