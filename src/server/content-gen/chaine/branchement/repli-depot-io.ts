/**
 * Repli humain d'un article déposé (lot L6a) : module léger, importé par le worker, le balayage des
 * jobs figés et la tâche `chaine-relecture`. Un dépôt n'est JAMAIS caché en `running_qa` ni
 * supprimé : `needs_review` + une fiche de relecture (`upsert`, une seule par job).
 */

import { prisma } from "@/lib/prisma";
import { CREATEUR_DEPOT } from "../../depot/depot";

/** Nom de la tâche BullMQ de la file `content-gen` (identifiant `chaine-relecture-<id>`). */
export const NOM_TACHE_RELECTURE = "chaine-relecture";

/** Identifiant BullMQ de la tâche d'un job déposé. */
export const idTacheRelecture = (jobId: string): string => `${NOM_TACHE_RELECTURE}-${jobId}`;

/**
 * Un dépôt encore `running_qa` passe en `needs_review` avec sa fiche. Idempotent ; sans effet sur un
 * job qui n'est plus `running_qa` ou qui n'est pas un dépôt manuel. Rend vrai si le repli a eu lieu.
 */
export async function replierEnRelectureHumaine(jobId: string, motif: string): Promise<boolean> {
  const job = await prisma.contentGenJob.findUnique({
    where: { id: jobId },
    select: { status: true, createdBy: true },
  });
  if (!job || job.createdBy !== CREATEUR_DEPOT || job.status !== "running_qa") return false;
  await prisma.$transaction([
    prisma.contentGenJob.update({
      where: { id: jobId },
      data: { status: "needs_review", completedAt: new Date(), errorMessage: motif },
    }),
    prisma.reviewQueue.upsert({
      where: { jobId },
      create: { jobId, status: "pending" },
      update: {},
    }),
  ]);
  return true;
}
