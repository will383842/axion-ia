/**
 * Branchement de `seo-avant-publication` sur le worker de publication (audit § 6). Même forme que
 * `faits-avant-publication-io` : la fiche repasse « pending » avec le motif. Aucune migration.
 */
import { prisma } from "@/lib/prisma";
import { logStepError } from "@/server/content-gen/shared/generation-log";
import { classerFondForme } from "../chaine/fond-forme";
import { controlerSeoAvantPublication } from "./seo-avant-publication";

/**
 * C44 lot 2 : seul le FOND retient (`meta-titre-marque`, erreur de marque). Les autres écarts (longueurs,
 * mot-clé, H1, Markdown, H2) sont de la FORME : les métas ont déjà été corrigées en amont par
 * `preparerMetas` ; ce qui reste est noté au journal et dans `reviewNotes`, l'article continue.
 * Rend `true` si l'article est RETENU (le worker doit s'arrêter).
 */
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
  const bloquants = ecarts.filter((e) => classerFondForme(e.code) === "fond");
  const avertissements = ecarts.filter((e) => classerFondForme(e.code) === "forme");
  if (avertissements.length > 0) {
    const note = avertissements.map((e) => e.detail).join(" ; ");
    await logStepError(
      args.cgJobId,
      "validation",
      `Avertissement SEO (publié quand même) : ${note}`,
      {
        codes: avertissements.map((e) => e.code),
        avertissement: true,
      },
    );
    await prisma.reviewQueue.update({
      where: { id: args.reviewQueueId },
      data: {
        reviewNotes: [args.reviewNotes?.slice(0, 500), `[SEO avertissement] ${note}`]
          .filter(Boolean)
          .join("\n")
          .slice(0, 1000),
      },
    });
  }
  if (bloquants.length === 0) return false;
  const motif = bloquants.map((e) => e.detail).join(" ; ");
  await logStepError(args.cgJobId, "validation", `Publication refusée (SEO) : ${motif}`, {
    codes: bloquants.map((e) => e.code),
  });
  await prisma.contentGenJob.update({
    where: { id: args.cgJobId },
    data: { status: "needs_review", errorMessage: `seo_${bloquants[0]!.code}`.slice(0, 500) },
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
