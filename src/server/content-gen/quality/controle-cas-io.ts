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
  // Build avec les stubs : aucune lecture de base.
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return masques;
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

/**
 * Vrai si l'article est une étude de cas qui ne passe pas le contrôle (noindex temporaire).
 * Lit elle-même le type du job d'origine (indépendant de l'interrupteur des gabarits).
 * Lecture seule ; panne de lecture ou article sans job = faux (rien n'est masqué).
 */
export async function casAMasquer(
  view: {
    readonly generatedByJobId?: string | null;
    readonly body: string;
  },
  locale: string,
): Promise<boolean> {
  // Le contrôle ne vaut que pour le texte français ; les autres langues ne sont jamais masquées.
  if (locale !== "fr") return false;
  const jobId = view.generatedByJobId;
  if (!jobId) return false;
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return false;
  try {
    const job = await prisma.contentGenJob.findUnique({
      where: { id: jobId },
      select: { contentType: true },
    });
    return analyserArticleCas(view.body, job?.contentType ?? null).problemes.length > 0;
  } catch {
    return false;
  }
}
