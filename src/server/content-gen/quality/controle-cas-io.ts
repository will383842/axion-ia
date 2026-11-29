/**
 * Contrôle des études de cas : lecture en base pour le sitemap (lecture seule, rien n'est écrit).
 *
 * Rend les slugs FR des cas publiés qui ne passent pas `analyserArticleCas`. Le sitemap les
 * exclut TANT QUE le texte n'est pas réécrit : filet temporaire, réversible. En cas d'erreur
 * de lecture, rend un ensemble vide (on ne masque jamais sur une panne).
 */

import { prisma } from "@/lib/prisma";
import { analyserArticleCas, TYPE_CAS } from "./controle-cas";

export async function slugsCasNonConformes(): Promise<Set<string>> {
  const masques = new Set<string>();
  try {
    const jobs = await prisma.contentGenJob.findMany({
      where: { contentType: TYPE_CAS },
      select: { id: true },
    });
    if (jobs.length === 0) return masques;
    const articles = await prisma.article.findMany({
      where: { status: "published", generatedByJobId: { in: jobs.map((j) => j.id) } },
      select: {
        translations: { where: { locale: "fr" }, take: 1, select: { slug: true, body: true } },
      },
    });
    for (const a of articles) {
      const t = a.translations[0];
      if (!t) continue;
      if (analyserArticleCas(t.body, TYPE_CAS).problemes.length > 0) masques.add(t.slug);
    }
  } catch {
    return new Set<string>();
  }
  return masques;
}
