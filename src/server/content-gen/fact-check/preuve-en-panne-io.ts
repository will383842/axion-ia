import { prisma } from "@/lib/prisma";
import { preuveAbsenteParPanne } from "./preuve-en-panne";

/** Lit le journal du job et dit si l'absence de preuve ressemble à une panne (voir `preuve-en-panne.ts`). */
export async function preuveFactCheckEnPanne(job: {
  readonly id: string;
  readonly createdAt: Date;
}): Promise<boolean> {
  // Lecture impossible : on ne devine pas une panne, l'article reste retenu comme avant (échec fermé).
  let lignes: Array<{ message: string; metadata: unknown }>;
  try {
    lignes = await prisma.generationLog.findMany({
      where: {
        jobId: job.id,
        step: "validation",
        OR: [
          { message: { startsWith: "Fact-check par Claude" } },
          { message: { startsWith: "Vérification finale par Claude" } },
        ],
      },
      select: { message: true, metadata: true },
      take: 20,
    });
  } catch {
    return false;
  }
  return preuveAbsenteParPanne({ lignes, creeLe: job.createdAt, maintenant: new Date() });
}
