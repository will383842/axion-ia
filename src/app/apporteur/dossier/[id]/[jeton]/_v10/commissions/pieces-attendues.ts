// Quelles pièces bloquent encore un versement ? Module PUR : il relit l'état des pièces du dossier.
import type { PieceVue } from "@/features/apporteurs-reseau/donnees";
import { PIECES_VIGILANCE } from "@/features/apporteurs-reseau/regles-dossier";

import type { PieceDeVersement } from "../textes-v10/versements";

/**
 * Les pièces à déposer pour un versement qui attend. Liste vide : tout est déposé, à nous de vérifier.
 * Pièces non lues, ou toutes conformes alors que le versement attend (attestation trop ancienne) : on les
 * redemande, jamais « nous vérifions » à tort.
 */
export function piecesADeposer(
  pieces: readonly Pick<PieceVue, "type" | "statut">[] | undefined,
): readonly PieceDeVersement[] {
  if (!pieces) return PIECES_VIGILANCE;
  const etats = PIECES_VIGILANCE.map((type) => ({
    type,
    statut: pieces.find((p) => p.type === type)?.statut,
  }));
  const manquantes = etats
    .filter((e) => e.statut === undefined || e.statut === "a_retransmettre")
    .map((e) => e.type);
  if (manquantes.length > 0) return manquantes;
  return etats.some((e) => e.statut === "deposee") ? [] : ["vigilance"];
}
