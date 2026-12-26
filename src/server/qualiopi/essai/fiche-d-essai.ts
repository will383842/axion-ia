/**
 * La fiche d'où l'on écrit relève-t-elle du banc d'essai ? Lue à la console et au départ (worker).
 * Une fiche d'essai n'écrit qu'aux adresses de la liste blanche. Il n'existe aucun drapeau d'essai
 * sur un apporteur ni sur un rendez-vous : un rendez-vous est d'essai par sa fiche client.
 * Une lecture impossible LÈVE : l'appelant refuse ou réessaie.
 */

import { prisma } from "@/lib/prisma";
import { stagiaireDEssai } from "./contexte";

export async function ficheDEssai(f: {
  readonly entiteType: string;
  readonly entiteId: string;
  readonly clientId: string | null | undefined;
}): Promise<boolean> {
  if (f.entiteType === "Trainee") return stagiaireDEssai(f.entiteId);
  if (f.entiteType === "Trainer") {
    const t = await prisma.trainer.findUnique({
      where: { id: f.entiteId },
      select: { estTestInterne: true },
    });
    return t?.estTestInterne === true;
  }
  if (!f.clientId) return false;
  const essai = await prisma.clientTestInterne.findUnique({
    where: { clientId: f.clientId },
    select: { clientId: true },
  });
  return essai !== null;
}
