/**
 * « Continuer cet article » : accorde une rallonge à UN article arrêté par son budget, et le relance.
 * Aucune migration : la rallonge vit dans `inputPayload` ; le travail déjà payé est repris.
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { Queue } from "bullmq";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/server/content-gen/shared/activity-log";
import { CONTENT_GEN_JOB_OPTIONS } from "@/server/content-gen/queue/job-options";
import { requeueContentGenJob } from "@/server/content-gen/recovery/backlog-recovery";
import { estJobEssaiClaude } from "@/server/content-gen/essai-claude";
import { estJobPorteur } from "@/server/content-gen/providers/job-porteur";
import {
  campagneArretee,
  campagneFermee,
  MESSAGE_CAMPAGNE_EN_PAUSE,
  MESSAGE_CAMPAGNE_FERMEE,
} from "@/server/content-gen/campaigns/campagne-arretee";
import {
  chargeAvecRallonge,
  MOTIF_RALLONGE_EN_COURS,
  peutContinuerArticle,
  PREFIXE_ATTENTE_BUDGET,
  relanceAbandonnee,
} from "@/server/content-gen/queue/budget-article";
import { refusEditeur, type ResultatAction } from "./_roles";
import { requireAdminWriteRateLimited } from "./_auth";

const JobIdSchema = z.string().min(1).max(64);

let file: Queue | null = null;
function fileContentGen(): Queue | null {
  if (file) return file;
  const url = process.env.REDIS_URL;
  if (!url) return null;
  file = new Queue("content-gen", {
    connection: { url },
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  return file;
}

const DEJA = "Cet article n'attend plus de rallonge : rechargez la page.";

export async function accorderRallongeBudget(id: string): Promise<ResultatAction> {
  JobIdSchema.parse(id);
  const session = await requireAdminWriteRateLimited(`accorderRallongeBudget:${id}`, {
    limit: 10,
    windowSec: 3600,
  });
  const refus = refusEditeur(session.role);
  if (refus) return refus;
  try {
    const job = await prisma.contentGenJob.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        contentType: true,
        targetSearchIntent: true,
        inputPayload: true,
        retryCount: true,
        errorMessage: true,
        outputJsonRaw: true,
        updatedAt: true,
        idempotencyKey: true,
        campaign: { select: { status: true, archivedAt: true } },
      },
    });
    if (!job || !peutContinuerArticle(job)) return { ok: false, message: DEJA };
    if (estJobPorteur(job) || estJobEssaiClaude(job) || job.contentType === "landing_ville") {
      return { ok: false, message: "Cette génération ne se relance pas depuis cet écran." };
    }
    if (campagneFermee(job.campaign)) return { ok: false, message: MESSAGE_CAMPAGNE_FERMEE };
    if (job.campaign && campagneArretee(job.campaign)) {
      return { ok: false, message: MESSAGE_CAMPAGNE_EN_PAUSE };
    }
    const queue = fileContentGen();
    if (!queue) throw new Error("redis_indisponible : REDIS_URL absent, rien n'a été modifié.");

    // Reprise d'une prise jamais mise en file : la rallonge est déjà inscrite, on n'en ajoute pas.
    const reprise = relanceAbandonnee(job);
    const charge = reprise ? job.inputPayload : chargeAvecRallonge(job.inputPayload);
    // Prise atomique : le motif (ou la date, pour une reprise) change, donc un second clic ne
    // trouve plus rien à prendre.
    const pris = await prisma.contentGenJob.updateMany({
      where: {
        id,
        status: "needs_review",
        errorMessage: reprise ? MOTIF_RALLONGE_EN_COURS : { startsWith: PREFIXE_ATTENTE_BUDGET },
        ...(reprise ? { updatedAt: job.updatedAt } : {}),
      },
      data: reprise
        ? { updatedAt: new Date() }
        : { errorMessage: MOTIF_RALLONGE_EN_COURS, inputPayload: charge as never },
    });
    if (pris.count === 0) return { ok: false, message: DEJA };

    const annuler = async (): Promise<void> => {
      // Reprise en échec : on laisse l'état tel quel, le bouton revient après le délai.
      if (reprise) return;
      await prisma.contentGenJob.updateMany({
        where: { id, status: "needs_review", errorMessage: MOTIF_RALLONGE_EN_COURS },
        data: { errorMessage: job.errorMessage, inputPayload: job.inputPayload as never },
      });
    };
    let enfile = false;
    try {
      enfile = await requeueContentGenJob(queue, {
        ...job,
        inputPayload: charge,
        errorMessage: MOTIF_RALLONGE_EN_COURS,
      });
    } catch (e) {
      await annuler();
      throw e;
    }
    if (!enfile) {
      await annuler();
      return { ok: false, message: "Relance impossible pour l'instant : réessayez." };
    }
    const base = `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/jobs`;
    revalidatePath(base);
    revalidatePath(`${base}/${id}`);
    await logActivity({
      session,
      action: "content-gen.job.rallonge-budget",
      targetType: "ContentGenJob",
      targetId: id,
    });
    return { ok: true, message: "Article relancé." };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "accorderRallongeBudget" } });
    throw e;
  }
}
