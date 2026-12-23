/**
 * Un dossier apporteur (création ou signature) ne cohabite pas avec une fiche candidate à la
 * corbeille : celle-ci est sortie de la corbeille et la restauration est journalisée
 * (`submission.restored`, raison `dossier_apporteur`). La fiche liée se trouve par `submissionId`
 * OU par la même empreinte d'adresse (le dossier est unique par empreinte, pas par fiche).
 * Aucune donnée personnelle dans le journal.
 */
import type { prisma } from "@/lib/prisma";

type Client = Pick<typeof prisma, "apporteurReseau" | "submission" | "activityLog">;

export const RAISON_DOSSIER_APPORTEUR = "dossier_apporteur";

/** Rend le nombre de fiches sorties de la corbeille. Écritures via `client` (transaction si fournie). */
export async function sortirCandidatDeLaCorbeille(
  client: Client,
  apporteurId: string,
): Promise<number> {
  const dossier = await client.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { submissionId: true, emailHash: true },
  });
  if (!dossier) return 0;
  const criteres = [
    ...(dossier.submissionId ? [{ id: dossier.submissionId }] : []),
    ...(dossier.emailHash ? [{ contactEmailHash: dossier.emailHash }] : []),
  ];
  if (criteres.length === 0) return 0;
  const fiches = await client.submission.findMany({
    where: { deletedAt: { not: null }, OR: criteres },
    select: { id: true },
  });
  let sorties = 0;
  for (const f of fiches) {
    const r = await client.submission.updateMany({
      where: { id: f.id, deletedAt: { not: null } },
      data: { deletedAt: null },
    });
    if (r.count !== 1) continue;
    sorties += 1;
    await client.activityLog.create({
      data: {
        adminUserId: null,
        action: "submission.restored",
        targetType: "submission",
        targetId: f.id,
        changes: { raison: RAISON_DOSSIER_APPORTEUR },
      },
    });
  }
  return sorties;
}
