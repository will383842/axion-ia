/**
 * Effacement du brouillon (module séparé de `reprise-et-budget` : celui-ci importe `bullmq`, que les
 * tests de l'orchestrateur, qui traversent `backlog-recovery`, mockent sans `UnrecoverableError`).
 */
import { Prisma, type PrismaClient } from "../../../../prisma/generated/client";

/** Marqueur du brouillon : la génération a eu lieu (et été payée), l'aval n'est pas terminé. */
export const MARQUEUR_GENERATION_TERMINEE = "generationTerminee";

/**
 * Efface le brouillon sauvegardé d'un job : à n'appeler que sur un rejeu VOLONTAIRE depuis la console
 * (« Réessayer », « Tout relancer »), pour obtenir un texte neuf. Les reprises automatiques
 * (balayages, reprise de la file) ne l'appellent jamais : elles gardent le brouillon payé.
 * Seul un `outputJsonRaw` portant le marqueur est touché (un retour du juge qualité, sans marqueur,
 * est conservé). Aucune migration : `outputJsonRaw` est une colonne JSON nullable existante.
 */
export async function effacerBrouillon(
  db: Pick<PrismaClient, "contentGenJob">,
  jobId: string,
): Promise<boolean> {
  const r = await db.contentGenJob.updateMany({
    where: { id: jobId, outputJsonRaw: { path: [MARQUEUR_GENERATION_TERMINEE], equals: true } },
    data: { outputJsonRaw: Prisma.DbNull },
  });
  return r.count > 0;
}
