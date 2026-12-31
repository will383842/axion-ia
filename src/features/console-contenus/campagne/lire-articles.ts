// Articles d'une campagne, pour sa fiche (lecture seule).

import "server-only";
import { prisma } from "@/lib/prisma";
import { listJobs } from "@/server/actions/content-gen/jobs";
import { contentTypeLabelFr, jobStatusLabelFr } from "@/server/content-gen/shared/admin-labels";
import { cleFiche } from "../liens";

export interface ArticleCampagne {
  readonly cle: string;
  /** `null` : pas encore écrit, aucun texte à ouvrir. */
  readonly titre: string | null;
  readonly sorte: string;
  readonly etat: string;
}

export interface PageArticles {
  readonly lignes: ReadonlyArray<ArticleCampagne>;
  readonly total: number;
  readonly page: number;
  readonly pages: number;
}

export async function lireArticlesCampagne(id: string, page: number): Promise<PageArticles> {
  let liste = await listJobs({ campaignId: id, page });
  // Au-delà de la dernière page : on revient à la dernière.
  if (liste.page > liste.totalPages) {
    liste = await listJobs({ campaignId: id, page: liste.totalPages });
  }
  // Un travail publié s'ouvre sur l'article en ligne, pas sur son brouillon.
  const publies = liste.rows.filter((r) => r.status === "published").map((r) => r.id);
  const articles =
    publies.length === 0
      ? []
      : await prisma.article.findMany({
          where: { generatedByJobId: { in: publies } },
          select: { id: true, generatedByJobId: true },
        });
  const parJob = new Map(articles.map((a) => [a.generatedByJobId, a.id]));
  return {
    total: liste.total,
    page: liste.page,
    pages: liste.totalPages,
    lignes: liste.rows.map((r) => {
      const article = parJob.get(r.id);
      return {
        cle: article ? cleFiche("a", article) : cleFiche("j", r.id),
        titre: r.title,
        sorte: contentTypeLabelFr(r.contentType),
        etat: jobStatusLabelFr(r.status),
      };
    }),
  };
}
