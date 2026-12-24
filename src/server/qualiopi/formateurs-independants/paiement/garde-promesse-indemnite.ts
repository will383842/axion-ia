/**
 * Lot L8-5 — on ne PROMET pas une indemnité qu'on n'a pas écrite : l'e-mail retenu
 * (F30 ou F31, étape 4 ou 5) ne s'approuve qu'une fois la ligne
 * `indemnite_annulation` écrite, sinon il partirait sans que rien ne soit payé.
 *
 * Module LÉGER (Prisma seulement) : la corbeille d'e-mails le charge.
 */

import { prisma } from "@/lib/prisma";

/** Marqueur : l'indemnité est traitée à la main (montant et référence au journal). */
export const MOTIF_INDEMNITE_A_LA_MAIN =
  "Mission fermée : indemnité d'annulation traitée à la main par un administrateur.";

const GABARITS_INDEMNITE: ReadonlySet<string> = new Set([
  "formateur-mission-retiree",
  "formateur-formation-annulee",
]);
const ETAPES_INDEMNITE: ReadonlySet<unknown> = new Set([4, 5]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Le motif du refus d'approbation, ou `null`. Dans le doute : refus. */
export async function refusPromesseIndemnite(email: {
  readonly template: string;
  readonly jobId: string | null;
  readonly payload: unknown;
}): Promise<string | null> {
  if (!GABARITS_INDEMNITE.has(email.template)) return null;
  const etape =
    email.payload !== null && typeof email.payload === "object"
      ? (email.payload as Record<string, unknown>).etape
      : undefined;
  if (!ETAPES_INDEMNITE.has(etape)) return null;
  const invérifiable =
    "Cet e-mail annonce une indemnité d'annulation, mais sa mission ne peut pas être vérifiée : il n'est pas parti.";
  // La clé d'envoi est « <gabarit>-<mission> » (moteur des missions).
  const missionId = email.jobId?.startsWith(`${email.template}-`)
    ? email.jobId.slice(email.template.length + 1)
    : "";
  if (!UUID.test(missionId)) return invérifiable;
  try {
    const m = await prisma.missionFormateur.findUnique({
      where: { id: missionId },
      select: { trainerId: true, sessionId: true, lettreBlocageMotif: true },
    });
    if (m === null) return invérifiable;
    // Traitée à la main : aucune ligne n'existe, la décision est au journal.
    if (m.lettreBlocageMotif === MOTIF_INDEMNITE_A_LA_MAIN) return null;
    const ligne = await prisma.trainerFeeLine.findFirst({
      where: {
        trainerId: m.trainerId,
        sessionId: m.sessionId,
        objet: "indemnite_annulation",
        statut: { not: "annule" },
      },
      select: { id: true },
    });
    return ligne === null
      ? "Cet e-mail annonce une indemnité d'annulation qui n'est pas écrite. Décidez-la d'abord sur la page « Missions » (formateurs), puis approuvez-le."
      : null;
  } catch {
    return invérifiable;
  }
}
