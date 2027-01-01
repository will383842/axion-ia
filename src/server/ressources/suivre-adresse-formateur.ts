/**
 * L'adresse d'un formateur vient de changer : sa ligne d'annuaire de l'espace ressources
 * (liée par `trainerId`) reçoit la nouvelle, et ses liens de connexion en attente sont fermés.
 * Ses sessions ouvertes tombent d'elles-mêmes : la garde compare l'empreinte d'adresse.
 *
 * Aucune ligne n'est fusionnée ni retirée.
 */

import { prisma } from "@/lib/prisma";
import { operationsTrace, preparerTraceRemplacement } from "@/server/email-manuel/trace-effacement";

/** Ne lève jamais : la fiche est déjà enregistrée. Les journaux ne portent aucune adresse. */
export async function suivreAdresseFormateur(trainerId: string, adresse: string): Promise<void> {
  try {
    const liees = await prisma.documentRecipient.findMany({
      where: { trainerId },
      select: { id: true, email: true },
    });
    // La colonne est `citext` : la casse ne fait pas une nouvelle adresse.
    const nouvelle = adresse.trim().toLowerCase();
    const aSuivre = liees.filter((l) => l.email.trim().toLowerCase() !== nouvelle);
    if (aSuivre.length === 0) return;

    const prise = await prisma.documentRecipient.findFirst({
      where: { email: adresse, id: { notIn: liees.map((l) => l.id) } },
      select: { id: true },
    });
    if (prise) {
      console.warn(
        `[ressources:annuaire] adresse déjà portée par une autre ligne, annuaire inchangé pour ${trainerId}`,
      );
      return;
    }

    const trace = await preparerTraceRemplacement(
      {
        adresses: aSuivre.map((l) => l.email),
        fiches: [{ entiteType: "Trainer", entiteId: trainerId }],
      },
      "formateur_adresse",
      trainerId,
    );
    const ids = aSuivre.map((l) => l.id);
    await prisma.$transaction([
      ...operationsTrace(prisma, trace),
      prisma.documentRecipient.updateMany({
        where: { id: { in: ids } },
        data: { email: adresse },
      }),
      prisma.ressourcesMagicLink.updateMany({
        where: { recipientId: { in: ids }, usedAt: null },
        data: { usedAt: new Date() },
      }),
    ]);
  } catch (err) {
    console.error(
      `[ressources:annuaire] adresse non reportée pour ${trainerId}`,
      err instanceof Error ? err.name : "erreur",
    );
  }
}
