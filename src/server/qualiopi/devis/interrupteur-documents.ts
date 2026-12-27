/**
 * Interrupteur de la page de documents du devis : `qualiopi.devis_documents.actif`.
 * Lu À L'APPEL (jamais au chargement du module). Clé absente ou base illisible = éteint.
 */
import { lireInterrupteurQualiopi, type EtatInterrupteur } from "../socle/interrupteurs";

export const LOT_DEVIS_DOCUMENTS = "devis_documents";

type ClientLecture = Parameters<typeof lireInterrupteurQualiopi>[1];

export async function etatDocumentsDevis(client?: ClientLecture): Promise<EtatInterrupteur> {
  return lireInterrupteurQualiopi(LOT_DEVIS_DOCUMENTS, client);
}
