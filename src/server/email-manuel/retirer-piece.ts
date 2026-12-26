/**
 * Retirer une pièce jointe d'un brouillon. Rien n'est supprimé : la ligne passe à `refusee`
 * (motif `retiree`) et le fichier reste à l'écart dans le stockage. Elle ne compte plus dans les
 * limites et ne part plus : le worker n'envoie que les pièces `acceptee` et saines.
 */

import { prisma } from "@/lib/prisma";

import {
  echec,
  estUuid,
  garde,
  journaliserGeste,
  type ActeurBrouillon,
  type Echec,
} from "./commun";
import { OPTIONS_TRANSACTION, brouillonNeutralise, lireEmailVerrouille } from "./verrou-email";

export type ResultatRetrait = { readonly ok: true } | Echec;

export async function retirerPieceJointe(entree: {
  readonly acteur: ActeurBrouillon;
  readonly emailManuelId: string;
  readonly pieceId: string;
}): Promise<ResultatRetrait> {
  const refus = garde(entree.acteur);
  if (refus) return refus;
  const { acteur } = entree;
  if (!estUuid(entree.emailManuelId) || !estUuid(entree.pieceId)) return echec("inconnu");
  return prisma.$transaction(async (tx): Promise<ResultatRetrait> => {
    // Même verrou que l'envoi et l'effacement RGPD : la ligne de l'e-mail d'abord.
    const v = await lireEmailVerrouille(tx, entree.emailManuelId);
    if (!v || v.ecrit_par_id !== acteur.id || v.statut !== "brouillon") return echec("inconnu");
    if (brouillonNeutralise(v)) return echec("neutralise");
    const n = await tx.emailManuelPieceJointe.updateMany({
      where: {
        id: entree.pieceId,
        emailManuelId: entree.emailManuelId,
        statut: { in: ["attendue", "controle", "acceptee"] },
      },
      data: { statut: "refusee", motifRefus: "retiree" },
    });
    if (n.count !== 1) return echec("inconnu");
    await journaliserGeste(tx, "piece_retiree", acteur.id, entree.emailManuelId, { exiger: true });
    return { ok: true };
  }, OPTIONS_TRANSACTION);
}
