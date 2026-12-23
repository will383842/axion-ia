/**
 * AUD-L7b : LE contrôle « un fait de cet article est démenti », partagé par tous les boutons qui
 * approuvent (`review.ts`). Deux sources : les barrières enregistrées avec le texte et
 * `FactCheckClaim` (article né de ce job). Une lecture en échec lève : rien n'est approuvé.
 */

import { faitsContredits, messageFaitsContredits } from "./approbation-forcee";

interface FicheLue {
  readonly jobId?: string | null;
  readonly job?: {
    readonly outputJsonRaw?: unknown;
    readonly outputBlogPostId?: string | null;
  } | null;
}

export interface LecteurFaits {
  readonly reviewQueue: { findUnique(a: unknown): PromiseLike<unknown> };
  readonly factCheckClaim: { findMany(a: unknown): PromiseLike<unknown> };
}

/** Message du refus qui cite le fait démenti, ou `null` si l'article n'en a aucun. */
export async function refusFaitDementi(db: unknown, reviewId: string): Promise<string | null> {
  const lecteur = db as LecteurFaits;
  const fiche = (await lecteur.reviewQueue.findUnique({
    where: { id: reviewId },
    select: { jobId: true, job: { select: { outputJsonRaw: true, outputBlogPostId: true } } },
  })) as FicheLue | null | undefined;
  if (!fiche) return null;
  const faits = faitsContredits(fiche.job?.outputJsonRaw);
  // `jobId` est obligatoire en base ; sans lui, le filtre viserait les articles de tous les jobs.
  if (fiche.jobId) {
    const articleId = fiche.job?.outputBlogPostId;
    const claims = (await lecteur.factCheckClaim.findMany({
      where: {
        status: "contradicted",
        article: {
          OR: [{ generatedByJobId: fiche.jobId }, ...(articleId ? [{ id: articleId }] : [])],
        },
      },
      select: { claim: true },
    })) as ReadonlyArray<{ claim: string }>;
    faits.push(...claims.map((c) => c.claim.trim()));
  }
  return faits.length > 0 ? messageFaitsContredits([...new Set(faits)]) : null;
}
