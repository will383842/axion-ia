/**
 * Un job annulé s'arrête et reste annulé.
 *
 * Le jeton d'exécution est `startedAt` : chaque prise du job l'écrit, et toute relance le remet
 * à `null` (`requeueContentGenJob`). Une ancienne exécution dont le jeton ne correspond plus ne
 * peut donc plus rien écrire. Aucune migration, aucun changement de charge BullMQ.
 *
 * `leverSiDelaiDepasse` reste synchrone et en mémoire : il ne voit pas l'annulation décidée
 * depuis un autre conteneur. Ces fonctions-ci relisent la ligne (clé primaire).
 */
import { prisma } from "@/lib/prisma";

export class JobAnnuleError extends Error {
  constructor(jobId: string) {
    super(`Job ${jobId} annulé ou relancé : cette exécution s'arrête.`);
    this.name = "JobAnnuleError";
  }
}

export type Etat = "a_nous" | "annule" | "relance";

/**
 * absent → « relance » ; statut `cancelled` → « annule » ; `startedAt` différent du jeton →
 * « relance » ; lecture en panne → « a_nous » (l'écriture conditionnelle reste le filet).
 */
export async function etatExecution(id: string, jeton: Date | null): Promise<Etat> {
  try {
    const l = await prisma.contentGenJob.findUnique({
      where: { id },
      select: { status: true, startedAt: true },
    });
    if (!l) return "relance";
    if (l.status === "cancelled") return "annule";
    const a = l.startedAt?.getTime() ?? null;
    const b = jeton?.getTime() ?? null;
    if (a !== b) return "relance";
    return "a_nous";
  } catch {
    return "a_nous";
  }
}

/** Lève `JobAnnuleError` si le job est annulé ou relancé. */
export async function leverSiAnnule(id: string, jeton: Date | null): Promise<void> {
  if ((await etatExecution(id, jeton)) !== "a_nous") throw new JobAnnuleError(id);
}

/** Écriture conditionnelle : seule l'exécution qui tient le jeton, sur un job non annulé. */
export async function ecrireSiProprietaire(
  id: string,
  jeton: Date | null,
  data: Record<string, unknown>,
): Promise<void> {
  const r = await prisma.contentGenJob.updateMany({
    where: { id, startedAt: jeton, status: { not: "cancelled" } },
    data: data as never,
  });
  if (r.count === 0) throw new JobAnnuleError(id);
}
