/**
 * Branchement de `faits-avant-publication` sur le worker de publication (audit G7, M6, M10).
 * Un seul appel côté worker. Aucune migration, aucune forme de job BullMQ modifiée : la fiche
 * repasse « pending » avec le motif, comme les autres barrières de publication.
 */

import { prisma } from "@/lib/prisma";
import { logStep, logStepError } from "@/server/content-gen/shared/generation-log";
import { controlerFaitsAvantPublication, texteNuDuCorps } from "./faits-avant-publication";

/**
 * Rend `true` si l'article est RETENU (le worker doit s'arrêter). Sinon remplace `output.bodyHtml`
 * par le corps sans les phrases chiffrées non sourcées. N'agit pas sur un article déjà inséré
 * ni sur une approbation humaine (`reviewedBy`), qui reste un feu vert délibéré.
 */
export async function appliquerFaitsAvantPublication(args: {
  readonly cgJobId: string;
  readonly reviewQueueId: string;
  readonly contentType: string;
  readonly output: Record<string, unknown>;
  readonly inputPayload: unknown;
  readonly reviewNotes: string | null;
}): Promise<boolean> {
  const decision = controlerFaitsAvantPublication({
    contentType: args.contentType,
    output: args.output,
    inputPayload: args.inputPayload,
  });
  if (decision.action === "publier") {
    if (decision.phrasesRetirees.length > 0) {
      args.output["bodyHtml"] = decision.bodyHtml;
      // `bodyText` (texte nu du corps, écrit par les générateurs d'actualités) est publié tel quel
      // (version Markdown pour les robots, résumé de la page actualité) : sans resynchronisation,
      // les phrases retirées du HTML resteraient en ligne par cette voie.
      if (typeof args.output["bodyText"] === "string") {
        args.output["bodyText"] = texteNuDuCorps(decision.bodyHtml);
      }
      await logStep(
        args.cgJobId,
        "validation",
        `${decision.phrasesRetirees.length} phrase(s) chiffrée(s) sans source retirée(s) avant publication`,
        { retirees: decision.phrasesRetirees.slice(0, 10) },
      );
    }
    return false;
  }
  await logStepError(args.cgJobId, "validation", `Publication refusée : ${decision.motif}`, {
    code: decision.code,
    ...decision.detail,
  });
  await prisma.contentGenJob.update({
    where: { id: args.cgJobId },
    data: { status: "needs_review", errorMessage: `faits_${decision.code}`.slice(0, 500) },
  });
  await prisma.reviewQueue.update({
    where: { id: args.reviewQueueId },
    data: {
      status: "pending",
      reviewNotes: [args.reviewNotes?.slice(0, 500), `[faits avant publication] ${decision.motif}`]
        .filter(Boolean)
        .join("\n")
        .slice(0, 1000),
    },
  });
  return true;
}
