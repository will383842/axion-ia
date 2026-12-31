/**
 * Contrôle d'accès des LECTURES gardées par un jeton de signature : le PDF de la pièce à signer
 * (`portail/signer/[token]/pdf`) et l'annexe « programme » d'une convention (`…/programme`).
 *
 * Un seul endroit : deux copies de ces refus divergeraient un jour en silence.
 */

import { prisma } from "@/lib/prisma";
import { circuitPour } from "@/server/qualiopi/documents/signature/parties-requises";
import { lireDevisASigner } from "@/server/qualiopi/documents/signature/devis-signature-queries";
import { verifierTokenDocument } from "@/server/qualiopi/documents/signature/token-document";

/**
 * La pièce du jeton, seulement si elle se relit encore : jeton valide (signature, non expiré, non
 * révoqué), pièce existante, non annulée, non remplacée (sauf pour la partie qui l'a déjà signée),
 * d'un circuit connu, avec un PDF. Devis brouillon, refusé ou expiré : non. `null` sinon, sans motif.
 */
export async function lirePieceParJeton(token: string) {
  const verif = await verifierTokenDocument(token);
  if (!verif.ok) return null;

  const piece = await prisma.documentGenere.findUnique({
    where: { id: verif.documentGenereId },
    select: {
      type: true,
      numero: true,
      pdfUrl: true,
      createdAt: true,
      annuleeAt: true,
      remplaceeParNumero: true,
      sessionId: true,
      clientId: true,
      session: { select: { clientId: true } },
    },
  });
  if (piece === null || piece.annuleeAt !== null) return null;
  // Remplacée : plus de relecture, sauf pour la partie qui a déjà signé cette pièce.
  if (piece.remplaceeParNumero != null) {
    const signee = await prisma.documentSignature.count({
      where: { documentGenereId: verif.documentGenereId, partie: verif.partie, revokedAt: null },
    });
    if (signee === 0) return null;
  }
  if (circuitPour(piece.type) === null) return null;
  if (piece.pdfUrl == null || piece.pdfUrl === "") return null;

  // Même garde que la page : un devis brouillon, refusé ou expiré ne se relit plus par un jeton
  // encore vivant. Lecture via `lireDevisASigner` (statut seul utilisé ici). Non reprise :
  // la cohérence `formulesActives`/`offreSha256`, qui bloque la SIGNATURE mais pas la relecture
  // d'un PDF déjà émis.
  if (piece.type === "devis") {
    const devis = await lireDevisASigner(verif.documentGenereId);
    if (devis === null) return null;
    const bloquant = devis.statutBloquant;
    if (bloquant === "brouillon" || bloquant === "refuse" || bloquant === "expire") return null;
  }

  return piece;
}
