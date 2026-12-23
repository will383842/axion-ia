import "server-only";

/**
 * « Photo à refaire » : la transaction qui marque la photo refusée, SANS e-mail (B6b).
 * Partagée par le bouton « Photo à refaire » (`photoARefaire`, qui envoie l'e-mail #3) et par
 * « Demander des précisions » (`demanderPrecisionsAction`, dont l'e-mail #4 porte la phrase de la photo).
 * Ni fichier ni consentement touchés : l'original privé et `photoConsentAt` restent.
 */
import { prisma } from "@/lib/prisma";

export interface FichePhoto {
  id: string;
  photoUrl256: string | null;
}

/** `true` si la photo a été marquée ; `false` si elle a changé entre-temps (rien n'est écrit). */
export async function marquerPhotoARefaire(
  p: FichePhoto,
  motif: string,
  adminUserId: string,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const r = await tx.teamMember.updateMany({
      where: { id: p.id, photoUrl256: p.photoUrl256, erasureRequestedAt: null },
      data: {
        photoEtat: "a_refaire",
        photoRefusMotif: motif,
        photoValideeAt: null,
        photoValideeParAdminId: null,
      },
    });
    if (r.count !== 1) return false;
    await tx.teamMemberEvent.create({
      data: {
        memberId: p.id,
        action: "photo_a_refaire",
        actor: adminUserId,
        details: { motif },
      },
    });
    return true;
  });
}
