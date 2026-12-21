/**
 * Branchement de `seo-avant-publication` sur le worker de publication (audit § 6). Même forme que
 * `faits-avant-publication-io` : la fiche repasse « pending » avec le motif. Aucune migration.
 */
import { prisma } from "@/lib/prisma";
import { logStepError } from "@/server/content-gen/shared/generation-log";
import { controlerSeoAvantPublication } from "./seo-avant-publication";

/** Rend `true` si l'article est RETENU (le worker doit s'arrêter). */
export async function appliquerSeoAvantPublication(args: {
  readonly cgJobId: string;
  readonly reviewQueueId: string;
  readonly contentType: string;
  readonly title: string;
  readonly metaTitle: string;
  readonly metaDescription: string;
  readonly bodyHtml: string;
  readonly motCle: string | null;
  readonly miseAJour?: boolean | undefined;
  readonly reviewNotes: string | null;
}): Promise<boolean> {
  const ecarts = controlerSeoAvantPublication(args);
  if (ecarts.length === 0) return false;
  const motif = ecarts.map((e) => e.detail).join(" ; ");
  await logStepError(args.cgJobId, "validation", `Publication refusée (SEO) : ${motif}`, {
    codes: ecarts.map((e) => e.code),
  });
  await prisma.contentGenJob.update({
    where: { id: args.cgJobId },
    data: { status: "needs_review", errorMessage: `seo_${ecarts[0]!.code}`.slice(0, 500) },
  });
  await prisma.reviewQueue.update({
    where: { id: args.reviewQueueId },
    data: {
      status: "pending",
      reviewNotes: [args.reviewNotes?.slice(0, 500), `[SEO avant publication] ${motif}`]
        .filter(Boolean)
        .join("\n")
        .slice(0, 1000),
    },
  });
  return true;
}
