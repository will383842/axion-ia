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

interface JobAFaits {
  readonly reviewId: string;
  readonly jobId: string;
  readonly outputJsonRaw: unknown;
  readonly outputBlogPostId?: string | null | undefined;
}

/** La même règle pour toute une liste, en UNE requête. Clé : `reviewId`. */
export async function refusFaitsDementisGroupes(
  db: unknown,
  jobs: ReadonlyArray<JobAFaits>,
): Promise<Map<string, string>> {
  const lecteur = db as LecteurFaits;
  const jobIds = jobs.map((j) => j.jobId).filter(Boolean);
  const articleIds = jobs.flatMap((j) => (j.outputBlogPostId ? [j.outputBlogPostId] : []));
  const claims = (await lecteur.factCheckClaim.findMany({
    where: {
      status: "contradicted",
      article: { OR: [{ generatedByJobId: { in: jobIds } }, { id: { in: articleIds } }] },
    },
    select: { claim: true, article: { select: { id: true, generatedByJobId: true } } },
  })) as ReadonlyArray<{
    claim: string;
    article: { id: string; generatedByJobId: string | null } | null;
  }>;
  const messages = new Map<string, string>();
  for (const j of jobs) {
    const faits = faitsContredits(j.outputJsonRaw);
    for (const c of claims) {
      if (
        c.article &&
        (c.article.generatedByJobId === j.jobId || c.article.id === j.outputBlogPostId)
      ) {
        faits.push(c.claim.trim());
      }
    }
    if (faits.length > 0) messages.set(j.reviewId, messageFaitsContredits([...new Set(faits)]));
  }
  return messages;
}
