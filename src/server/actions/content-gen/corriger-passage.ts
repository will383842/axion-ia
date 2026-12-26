/**
 * « Corriger un passage » sur une fiche à relire : la sortie d'un article de chaîne (ou d'un dépôt)
 * refusé, corrigée à la main, sans appel de modèle. La fiche reste en attente.
 */
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { peutEcrire } from "@/server/auth/habilitations";
import { prisma } from "@/lib/prisma";
import { empreinteSortie } from "@/server/content-gen/porte-qualite/empreinte";
import { corrigerPassage } from "@/server/content-gen/publication/corriger-passage";
import { messageRefusNonForcable } from "@/server/content-gen/quality/refus-non-forcables";
import { logActivity } from "@/server/content-gen/shared/activity-log";

import { requireAdmin } from "./_auth";
import type { ResultatAction } from "./_roles";

const STATUTS_EN_REECRITURE: ReadonlyArray<string> = [
  "queued",
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
  "quality_improving",
];

const SaisieSchema = z.object({
  id: z.string().uuid(),
  ancien: z.string().max(5000),
  nouveau: z.string().max(5000),
});

const CHANGEE = "La fiche ou son texte vient de changer : rechargez la page. Rien n'a été modifié.";

export async function corrigerPassageRelecture(
  id: string,
  ancien: string,
  nouveau: string,
  endroit?: string,
  empreinteTexteVu?: string,
): Promise<ResultatAction> {
  const session = await requireAdmin();
  if (!peutEcrire(session.role)) {
    return { ok: false, message: "Votre rôle permet de lire cette page, pas d'y décider." };
  }
  const saisie = SaisieSchema.safeParse({ id, ancien, nouveau });
  if (!saisie.success) {
    return { ok: false, message: "Saisie trop longue : 5 000 caractères au plus." };
  }

  type Issue = ResultatAction & { jobId?: string; contentType?: string; sortie?: unknown };
  const issue = await prisma.$transaction(async (tx): Promise<Issue> => {
    const fiche = await tx.reviewQueue.findUnique({
      where: { id },
      select: {
        status: true,
        jobId: true,
        reviewNotes: true,
        job: {
          select: {
            status: true,
            contentType: true,
            outputJsonRaw: true,
            outputBlogPostId: true,
          },
        },
      },
    });
    if (!fiche || fiche.status !== "pending" || !fiche.job) return { ok: false, message: CHANGEE };
    if (STATUTS_EN_REECRITURE.includes(fiche.job.status)) {
      return {
        ok: false,
        message: "Ce texte est en cours de réécriture : attendez qu'il finisse.",
      };
    }
    if (fiche.job.outputBlogPostId) {
      return {
        ok: false,
        message: "Cet article existe déjà : corrigez-le depuis sa page d'article.",
      };
    }
    if (empreinteTexteVu && empreinteSortie(fiche.job.outputJsonRaw) !== empreinteTexteVu) {
      return { ok: false, message: CHANGEE };
    }
    const r = corrigerPassage(fiche.job.outputJsonRaw, ancien, nouveau, endroit);
    if (!r.ok) return r;

    const note =
      `[correction à la main] ${session.email} : « ${ancien.trim()} » ` +
      (nouveau.trim() ? `remplacé par « ${nouveau.trim()} »` : "retiré");
    // La fiche d'abord : si elle vient d'être décidée, rien n'est écrit sur le job.
    const prise = await tx.reviewQueue.updateMany({
      where: { id, status: "pending" },
      data: { reviewNotes: fiche.reviewNotes ? `${fiche.reviewNotes}\n${note}` : note },
    });
    if (prise.count === 0) return { ok: false, message: CHANGEE };
    const ecrit = await tx.contentGenJob.updateMany({
      where: { id: fiche.jobId, status: fiche.job.status },
      data: { outputJsonRaw: r.sortie as never },
    });
    // Le job a changé d'état : la transaction entière est annulée.
    if (ecrit.count === 0) throw new Error("correction_job_change");
    return { ok: true, jobId: fiche.jobId, contentType: fiche.job.contentType, sortie: r.sortie };
  });
  if (!issue.ok) return { ok: false, message: issue.message };

  await logActivity({
    session,
    action: "content-gen.review.corriger-passage",
    targetType: "ReviewQueue",
    targetId: id,
    changes: { ancien, nouveau, endroit: endroit ?? null },
  });
  revalidatePath(`/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/review-queue/${id}`);
  const reste = messageRefusNonForcable(issue.contentType!, issue.sortie);
  return {
    ok: true,
    message: reste
      ? `Passage corrigé. Il reste à corriger : ${reste}`
      : "Passage corrigé. Relisez, puis approuvez.",
  };
}
