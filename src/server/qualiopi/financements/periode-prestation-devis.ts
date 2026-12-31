/**
 * Période de RÉALISATION d'une facture faite depuis un devis (art. 242 nonies A ann. II CGI).
 *
 * Une telle facture ne porte pas de `sessionId` : sans cette lecture, le gabarit imprime la date
 * d'émission alors que la session du devis peut avoir lieu des semaines plus tard. Même règle à
 * l'émission et à la régénération du PDF.
 */
import type { Prisma } from "../../../../prisma/generated/client";
import { periodePrestationSession } from "@/server/qualiopi/financements/periode-prestation";
import { sessionsDuDevis } from "@/server/qualiopi/sessions/reaffectation";

/** Acompte d'un devis qui n'a encore aucune session : la date d'émission y serait fausse. */
export const PERIODE_ACOMPTE_SANS_SESSION = "à venir, selon le calendrier du devis";

/**
 * Du début le plus tôt à la fin la plus tardive des sessions du devis, reports suivis
 * (`sessionsDuDevis`), sans les annulées ni les reportées. `undefined` sans session utilisable :
 * aucune date n'est inventée.
 */
export async function periodePrestationDevis(
  db: Prisma.TransactionClient,
  devisId: string,
): Promise<string | undefined> {
  const ids = await sessionsDuDevis(db, devisId);
  if (ids.length === 0) return undefined;
  const sessions = await db.trainingSession.findMany({
    where: { id: { in: ids }, statut: { notIn: ["annulee", "reportee"] } },
    select: { dateDebut: true, dateFin: true },
  });
  const datees = sessions.filter((s) => periodePrestationSession(s) !== undefined);
  if (datees.length === 0) return undefined;
  return periodePrestationSession({
    dateDebut: new Date(Math.min(...datees.map((s) => s.dateDebut.getTime()))),
    dateFin: new Date(Math.max(...datees.map((s) => s.dateFin.getTime()))),
  });
}
