/**
 * La fiche d'un formateur est enregistrée : sa ligne d'annuaire de l'espace ressources
 * (liée par `trainerId`) porte la même adresse. Si elle en portait une autre, elle reçoit la
 * bonne et ses liens de connexion en attente sont fermés ; sinon, rien n'est écrit.
 * Ses sessions ouvertes tombent d'elles-mêmes : la garde compare l'empreinte d'adresse.
 *
 * Aucune ligne n'est fusionnée ni retirée. Une ligne effacée ne suit pas.
 */

import { prisma } from "@/lib/prisma";
import { operationsTrace, preparerTraceRemplacement } from "@/server/email-manuel/trace-effacement";

/** Adresse laissée par un effacement sur une ligne d'annuaire. */
const estEffacee = (adresse: string): boolean => /^erased:.*@erased\.local$/i.test(adresse.trim());

/** Ne lève jamais : la fiche est déjà enregistrée. Les journaux ne portent aucune adresse. */
export async function suivreAdresseFormateur(trainerId: string, adresse: string): Promise<void> {
  try {
    const liees = await prisma.documentRecipient.findMany({
      where: { trainerId },
      select: { id: true, email: true },
    });
    // La colonne est `citext` : la casse ne fait pas une nouvelle adresse.
    const nouvelle = adresse.trim().toLowerCase();
    const aSuivre = liees.filter(
      (l) => !estEffacee(l.email) && l.email.trim().toLowerCase() !== nouvelle,
    );
    if (aSuivre.length === 0) return;

    const prise = await prisma.documentRecipient.findFirst({
      where: { email: adresse, id: { notIn: liees.map((l) => l.id) } },
      select: { id: true },
    });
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

    // L'annuaire admet plusieurs lignes par adresse : le doublon est signalé, rien n'est fusionné.
    if (prise) {
      console.warn(
        `[ressources:annuaire] adresse aussi portée par une autre ligne, à vérifier pour ${trainerId}`,
      );
    }
  } catch (err) {
    console.error(
      `[ressources:annuaire] adresse non reportée pour ${trainerId}`,
      err instanceof Error ? err.name : "erreur",
    );
  }
}
