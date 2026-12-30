/**
 * Espace client : ce que chaque session a remis à ses inscrits. Deux lectures groupées (sessions, puis journal
 * des e-mails), jamais une par personne. La règle est dans `perimetre-espace-client.ts`.
 */
import {
  envoisDeConvocationArrives,
  informationsDe,
  SELECT_ENVOI_ARRIVE,
  SELECT_SESSION_A_INFORMER,
  type InformationsSessions,
} from "@/server/qualiopi/espace-client/perimetre-espace-client";

import type { Prisma } from "../../../../prisma/generated/client";

/** Une session hors de la clause n'informe personne. */
export async function lireInformations(
  db: Pick<Prisma.TransactionClient, "emailLog" | "trainingSession">,
  regle: Prisma.TrainingSessionWhereInput,
): Promise<InformationsSessions> {
  const sessions = await db.trainingSession.findMany({
    where: regle,
    select: SELECT_SESSION_A_INFORMER,
  });
  const inscriptions = sessions.flatMap((s) => s.enrollments.map((e) => e.id));
  const envois =
    inscriptions.length === 0
      ? []
      : await db.emailLog.findMany({
          where: envoisDeConvocationArrives(inscriptions),
          select: SELECT_ENVOI_ARRIVE,
        });
  return informationsDe(sessions, envois);
}
