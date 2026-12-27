/**
 * Article de chaîne TERMINÉ (`chaine.issue = a_relire`, texte présent) : une relance ne l'efface pas
 * et ne le régénère pas (aucun appel payant), elle le remet en relecture.
 */
import { prisma } from "@/lib/prisma";

export function estArticleChaineTermine(sortie: unknown): boolean {
  if (!sortie || typeof sortie !== "object") return false;
  const s = sortie as { chaine?: { issue?: unknown }; bodyHtml?: unknown };
  return (
    s.chaine?.issue === "a_relire" && typeof s.bodyHtml === "string" && s.bodyHtml.trim() !== ""
  );
}

/** Faux si le job a changé de statut entre-temps : rien n'est alors écrit. */
export async function remettreArticleEnRelecture(jobId: string, statut: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const r = await tx.contentGenJob.updateMany({
      where: { id: jobId, status: statut as never },
      data: { status: "needs_review", errorMessage: null, completedAt: new Date() },
    });
    if (r.count === 0) return false;
    await tx.reviewQueue.upsert({
      where: { jobId },
      create: { jobId, status: "pending" },
      update: { status: "pending", reviewedBy: null, reviewedAt: null },
    });
    return true;
  });
}
