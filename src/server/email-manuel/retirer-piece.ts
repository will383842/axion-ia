/**
 * Retirer une pièce jointe d'un brouillon (parcours E1). Rien n'est supprimé : la ligne passe à
 * `refusee` (motif `retiree`) et le fichier reste à l'écart dans le stockage. Elle ne compte plus
 * dans les limites et ne part plus : le worker n'envoie que les pièces `acceptee` et saines.
 */

import { prisma } from "@/lib/prisma";

import {
  echecBrouillon,
  estUuid,
  garde,
  type ActeurBrouillon,
  type EchecBrouillon,
} from "./brouillon";

export type ResultatRetrait = { readonly ok: true } | EchecBrouillon;

export async function retirerPieceJointe(entree: {
  readonly acteur: ActeurBrouillon;
  readonly emailManuelId: string;
  readonly pieceId: string;
}): Promise<ResultatRetrait> {
  const refus = garde(entree.acteur);
  if (refus) return refus;
  if (!estUuid(entree.emailManuelId) || !estUuid(entree.pieceId)) return echecBrouillon("inconnu");
  return prisma.$transaction(async (tx) => {
    // Même verrou que l'envoi et l'effacement RGPD : la ligne de l'e-mail d'abord.
    const lignes = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT e.id FROM "emails_manuels" e
      WHERE e.id = ${entree.emailManuelId.toLowerCase()}::uuid
        AND e.ecrit_par_id = ${entree.acteur.id.toLowerCase()}::uuid
        AND e.statut = 'brouillon'
      FOR UPDATE`;
    if (lignes.length !== 1) return echecBrouillon("inconnu");
    const n = await tx.emailManuelPieceJointe.updateMany({
      where: {
        id: entree.pieceId,
        emailManuelId: entree.emailManuelId,
        statut: { in: ["attendue", "controle", "acceptee"] },
      },
      data: { statut: "refusee", motifRefus: "retiree" },
    });
    return n.count === 1 ? ({ ok: true } as const) : echecBrouillon("inconnu");
  });
}
