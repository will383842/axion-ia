/**
 * Nombre d'actualités publiées depuis plus de 90 jours et encore en ligne, pour la console (administrateurs).
 * Lecture seule : rien n'est archivé ici. `null` = illisible.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

export async function compterActualitesAnciennes(
  prisma: Pick<PrismaClient, "$queryRaw">,
): Promise<number | null> {
  try {
    const lignes = await prisma.$queryRaw<Array<{ n: number }>>`
      SELECT count(DISTINCT a.id)::int AS n
      FROM content_gen_jobs j
      JOIN articles a ON a.id = j."outputBlogPostId"
      WHERE j."contentType" = 'blog_from_rss'
        AND j.status = 'published'
        AND a.status = 'published'
        AND j."completedAt" < now() - interval '90 days'`;
    return lignes[0]?.n ?? null;
  } catch {
    return null;
  }
}
