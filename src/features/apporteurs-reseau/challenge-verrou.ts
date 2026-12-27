/**
 * Challenges d'apporteurs — le verrou d'UNE prime, commun au constat et aux gestes de la console.
 * Module sans `server-only` : atteint par le WORKER.
 */
import type { Prisma } from "../../../prisma/generated/client";

import { prisma } from "@/lib/prisma";

/**
 * RÉSERVE la ligne prime le temps d'une décision (constat, « garder », « confirmer la reprise »).
 * Verrou consultatif de transaction, même clé pour tous : ils passent l'un derrière l'autre, et
 * chacun relit le statut SOUS le verrou, AVANT tout mouvement d'argent.
 */
export async function sousVerrouPrime<T>(
  id: string,
  travail: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`prime-challenge:${id}`}))`;
      return travail(tx);
    },
    // La reprise peut appeler le relais d'e-mail et le stockage : bien plus que les 5 s par défaut.
    { timeout: 120_000, maxWait: 15_000 },
  );
}
