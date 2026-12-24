/**
 * Lot L8-5 — « Indemnité traitée à la main » : quand l'outil ne peut pas l'écrire
 * (honoraires ou TVA non figés, relevé du mois déjà validé, journées introuvables).
 * L'administrateur dit le montant et la référence. AUCUNE ligne payable n'est créée :
 * la décision est au journal, la mission porte son marqueur et sort de la liste.
 */

import { prisma } from "@/lib/prisma";
import { journaliser } from "@/server/journal/journaliser";
import {
  DELAIS_TRANSACTION_SOUS_VERROU_REMUNERATION,
  prendreVerrousRemuneration,
} from "@/server/qualiopi/remuneration/verrou-remuneration";

import {
  MOTIF_FERMEE_LETTRE_SIGNEE,
  MOTIF_INDEMNITE_A_DECIDER,
  MOTIF_INDEMNITE_A_LA_MAIN,
} from "../moteur-mission";

export type IssueALaMain = "faite" | "refusee" | "deja_ecrite";

export async function declarerIndemniteALaMain(d: {
  readonly missionId: string;
  readonly montantCents: number;
  readonly reference: string;
  readonly auteurId: string;
}): Promise<IssueALaMain> {
  const reference = d.reference.trim();
  if (!Number.isInteger(d.montantCents) || d.montantCents <= 0 || reference.length < 3) {
    return "refusee";
  }
  const m = await prisma.missionFormateur.findUnique({
    where: { id: d.missionId },
    select: { trainerId: true, sessionId: true },
  });
  if (m === null) return "refusee";
  return prisma.$transaction(async (tx) => {
    await prendreVerrousRemuneration(tx, { periodes: [], trainerIds: [m.trainerId] });
    const relue = await tx.missionFormateur.findUnique({
      where: { id: d.missionId },
      select: { lettreBlocageMotif: true },
    });
    const enAttente = [MOTIF_FERMEE_LETTRE_SIGNEE, MOTIF_INDEMNITE_A_DECIDER];
    if (!enAttente.includes(relue?.lettreBlocageMotif ?? "")) return "refusee";
    const ligne = await tx.trainerFeeLine.findFirst({
      where: {
        trainerId: m.trainerId,
        sessionId: m.sessionId,
        objet: "indemnite_annulation",
        statut: { not: "annule" },
      },
      select: { id: true },
    });
    if (ligne !== null) return "deja_ecrite";
    await tx.missionFormateur.updateMany({
      where: { id: d.missionId },
      data: { lettreBlocageMotif: MOTIF_INDEMNITE_A_LA_MAIN },
    });
    await journaliser(
      tx,
      {
        action: "qualiopi.mission.indemnite_traitee_a_la_main",
        targetType: "MissionFormateur",
        targetId: d.missionId,
        changes: { montantTtcCents: d.montantCents, reference },
        session: { userId: d.auteurId },
      },
      { exiger: true },
    );
    return "faite";
  }, DELAIS_TRANSACTION_SOUS_VERROU_REMUNERATION);
}
