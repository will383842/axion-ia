/**
 * Pastille du menu « Collaborateurs » : le nombre de fiches « à valider » (ce qu'il RESTE à relire ; descend à zéro).
 * Une fiche « en_apercu » n'est pas comptée : le filtre est sur le statut seul, on ne l'élargit pas.
 * Fail-soft : 0 sur erreur ou base de build (stub).
 */
import { prisma } from "@/lib/prisma";

export async function compterCollaborateursAValider(): Promise<number> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return 0;
  try {
    return await prisma.teamMember.count({
      where: { status: "a_valider", erasureRequestedAt: null },
    });
  } catch {
    return 0;
  }
}
