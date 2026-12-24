/**
 * Ce qui fait d'une ligne de la corbeille un « e-mail de devis » (B3-S1, I2-3).
 *
 * Valider un e-mail de devis, avec ou sans lien, ou en lire l'aperçu, exige en plus des droits
 * de la file l'accès aux échanges du dossier client. Une seule règle pour les deux. Module pur.
 */
import { CLE_MARQUEUR } from "@/server/qualiopi/documents/signature/lien-a-l-envoi";

const GABARITS_EMAIL_DEVIS: readonly string[] = ["devis-envoi", "relance-devis-client"];

function commeObjet(payload: unknown): Record<string, unknown> {
  return payload !== null && typeof payload === "object" && !Array.isArray(payload)
    ? (payload as Record<string, unknown>)
    : {};
}

/** Courriel d'envoi, de renvoi ou de relance d'un devis (avec ou sans lien). */
export function estEmailDeDevis(template: string, payload: unknown): boolean {
  return GABARITS_EMAIL_DEVIS.includes(template) || commeObjet(payload)[CLE_MARQUEUR] !== undefined;
}
