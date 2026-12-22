/**
 * Content Generator — « Repasser la porte » (PORTE-R).
 *
 * Une fiche en attente dont le verdict de la porte est absent, sans empreinte ou plus ancien que
 * le texte ne peut pas être publiée « malgré le score ». Ce geste rejoue la porte sur le texte
 * ACTUEL du job, sans le régénérer ni le modifier : il n'écrit que la ligne de verdict
 * (via `observerJobPorte`) et une ligne de journal. Ni texte, ni score, ni statut de fiche.
 */

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { observerJobPorte } from "@/server/content-gen/porte-qualite-io";
import { logActivity } from "@/server/content-gen/shared/activity-log";
import type { ResultatAction } from "./_roles";
import { requireAdmin } from "./_auth";

const ReviewIdSchema = z.string().min(1).max(64);
const UUID_JOURNAL = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Même liste que `STATUTS_JOB_EN_REECRITURE` de review.ts (non exportée : fichier « use server »). */
const STATUTS_JOB_EN_REECRITURE: ReadonlyArray<string> = [
  "queued",
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
  "quality_improving",
];

const DELAI_ANTI_DOUBLE_CLIC_MS = 60_000;

export async function repasserPorte(reviewId: string): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Même garde que approveReviewMalgreScore.
  if (session.role !== "super_admin") {
    return { ok: false, message: "Réservé au rôle super_admin." };
  }
  if (!ReviewIdSchema.safeParse(reviewId).success) {
    return { ok: false, message: "Fiche invalide. Rien n'a été modifié." };
  }

  const review = await prisma.reviewQueue.findUnique({
    where: { id: reviewId },
    select: {
      id: true,
      status: true,
      job: { select: { id: true, status: true, contentType: true, outputJsonRaw: true } },
    },
  });
  if (!review || !review.job) {
    return { ok: false, message: "Fiche introuvable. Rien n'a été modifié." };
  }
  if (review.status !== "pending") {
    return {
      ok: false,
      message:
        "Cette fiche n'est plus en attente : la porte ne se repasse que sur une fiche en attente.",
    };
  }
  if (STATUTS_JOB_EN_REECRITURE.includes(review.job.status)) {
    return {
      ok: false,
      message:
        "Ce texte est en cours de réécriture : attendez qu'il soit terminé, puis relisez-le.",
    };
  }

  const dernier = await prisma.contentQualityVerdict.findFirst({
    where: { jobId: review.job.id },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (dernier && Date.now() - dernier.createdAt.getTime() < DELAI_ANTI_DOUBLE_CLIC_MS) {
    return {
      ok: false,
      message: "La porte vient d'être repassée : patientez une minute avant de recommencer.",
    };
  }

  // Texte relu tel quel, transmis tel quel : aucune écriture du texte, du score ni de la fiche.
  const issue = await observerJobPorte(
    review.job.id,
    review.job.contentType,
    review.job.outputJsonRaw,
  );

  await logActivity({
    session,
    action: "content-gen.review.repasser-porte",
    targetType: "ReviewQueue",
    targetId: UUID_JOURNAL.test(reviewId) ? reviewId : null,
    changes: {
      reviewId,
      jobId: review.job.id,
      issue,
      userId: session.userId,
      le: new Date().toISOString(),
    },
  });
  revalidatePath(`/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/review-queue`);

  if (issue !== "ecrit") {
    return {
      ok: false,
      message:
        "La porte n'a pas enregistré de verdict (porte éteinte, texte sauté ou erreur). Rien n'a été modifié.",
    };
  }
  return { ok: true, message: "Porte repassée : nouveau verdict enregistré." };
}
