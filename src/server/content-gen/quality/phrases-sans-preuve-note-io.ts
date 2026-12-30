/**
 * Écrit sur la fiche de relecture la note « phrase sans preuve ». Aide à la relecture seulement :
 * une fiche déjà tranchée n'est pas touchée, une erreur est ignorée, l'article reste approuvable.
 */

import type { PrismaClient } from "../../../../prisma/generated/client";
import { noteDeRelecture, type EntreePhrasesSansPreuve } from "./phrases-sans-preuve-publication";

export async function ajouterNotePhrasesSansPreuve(
  db: Pick<PrismaClient, "reviewQueue">,
  jobId: string,
  entree: EntreePhrasesSansPreuve,
): Promise<void> {
  try {
    const note = noteDeRelecture(entree);
    if (!note) return;
    const fiche = await db.reviewQueue.findUnique({
      where: { jobId },
      select: { status: true, reviewNotes: true },
    });
    if (fiche?.status !== "pending" || fiche.reviewNotes?.includes(note)) return;
    await db.reviewQueue.updateMany({
      where: { jobId, status: "pending" },
      data: {
        reviewNotes: [fiche.reviewNotes?.slice(0, 2500), note].filter(Boolean).join("\n"),
      },
    });
  } catch {
    // La note est une aide : sa perte ne change ni l'article ni son approbation.
  }
}
