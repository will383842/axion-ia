// Quelles pièces bloquent encore un versement ? Module PUR : il relit l'état des pièces du dossier.
import type { PieceVue } from "@/features/apporteurs-reseau/donnees";
import { PIECES_VIGILANCE } from "@/features/apporteurs-reseau/regles-dossier";

import type { PieceDeVersement } from "../textes-v10/versements";

/**
 * Les pièces à déposer pour un versement qui attend. Liste vide : rien à redéposer.
 * Une attestation de vigilance acceptée mais périmée est à redéposer. Pièces non lues, ou toutes conformes
 * sans date de validité connue alors que le versement attend : on les redemande, jamais « nous vérifions »
 * à tort.
 */
export function piecesADeposer(
  pieces: readonly Pick<PieceVue, "type" | "statut" | "expireAt">[] | undefined,
  maintenant: Date = new Date(),
): readonly PieceDeVersement[] {
  if (!pieces) return PIECES_VIGILANCE;
  const etats = PIECES_VIGILANCE.map((type) => ({
    type,
    piece: pieces.find((p) => p.type === type),
  }));
  const manquantes = etats
    .filter(
      ({ type, piece }) =>
        piece === undefined ||
        piece.statut === "a_retransmettre" ||
        (type === "vigilance" &&
          piece.statut === "conforme" &&
          !!piece.expireAt &&
          piece.expireAt.getTime() <= maintenant.getTime()),
    )
    .map((e) => e.type);
  if (manquantes.length > 0) return manquantes;
  if (etats.some((e) => e.piece!.statut === "deposee")) return [];
  return etats.some((e) => e.type === "vigilance" && e.piece!.expireAt) ? [] : ["vigilance"];
}
