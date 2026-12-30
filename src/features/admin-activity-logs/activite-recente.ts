import { conditionJournal } from "@/features/emails-non-ranges/acces";
import { prisma } from "@/lib/prisma";

export interface LigneActivite {
  readonly id: string;
  readonly action: string;
  readonly createdAt: Date;
  readonly adminEmail: string | null;
}

/** « Activité récente » de l'accueil, selon le rôle. Stub-safe (build sans base : liste vide). */
export async function lireActiviteRecente(
  role: string | null | undefined,
): Promise<LigneActivite[]> {
  try {
    const rows = await prisma.activityLog.findMany({
      where: conditionJournal(role),
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        action: true,
        createdAt: true,
        adminUser: { select: { email: true } },
      },
    });
    return rows.map((a) => ({
      id: a.id,
      action: a.action,
      createdAt: a.createdAt,
      adminEmail: a.adminUser?.email ?? null,
    }));
  } catch {
    return [];
  }
}
