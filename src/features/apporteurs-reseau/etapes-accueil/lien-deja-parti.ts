/**
 * Le lien du dossier est-il déjà parti par son propre e-mail, et est-il encore valable (W-P1-12) ?
 * Accepté par le relais, sans rebond, depuis moins de 25 jours (le lien vaut 30 jours).
 */

import { prisma } from "@/lib/prisma";

export async function lienDossierDejaParti(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<boolean> {
  const n = await prisma.emailLog.count({
    where: {
      template: "apporteur-dossier-lien",
      entityType: "ApporteurReseau",
      entityId: apporteurId,
      status: "sent",
      bounceType: null,
      sentAt: { gt: new Date(maintenant.getTime() - 25 * 86_400_000) },
    },
  });
  return n > 0;
}
