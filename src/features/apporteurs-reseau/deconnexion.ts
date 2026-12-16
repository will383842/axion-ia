import "server-only";
import { prisma } from "@/lib/prisma";
/** Coupe le lien personnel en cours (et tous les liens déjà envoyés). Compare-and-set sur versionLien. */
export async function deconnecterApporteur(
  apporteurId: string,
  versionLue: number,
): Promise<boolean> {
  if (typeof apporteurId !== "string" || apporteurId.length === 0) return false;
  if (!Number.isInteger(versionLue)) return false;
  return prisma.$transaction(async (tx) => {
    const r = await tx.apporteurReseau.updateMany({
      where: { id: apporteurId, versionLien: versionLue },
      data: { versionLien: { increment: 1 } },
    });
    if (r.count !== 1) return false; // déjà déconnecté ou lien changé entre-temps : rien à faire
    await tx.activityLog.create({
      data: {
        action: "apporteur.deconnexion",
        targetType: "apporteur_reseau",
        targetId: apporteurId,
        changes: { versionLien: { de: versionLue, a: versionLue + 1 }, par: "apporteur" },
      },
    });
    return true;
  });
}
