// Lecture du calendrier (base de données). Lecture seule, aucune écriture.
// L'assemblage est dans `calendrier-donnees.ts` (pur, testé).

import { prisma } from "@/lib/prisma";
import { PLAN_COMPLET } from "@/server/content-gen/plan-365/plan-complet";
import { PREFIXE_CLE_PLAN_365 } from "@/server/content-gen/plan-365/plan-365";
import {
  construireCalendrier,
  type ArticlePublieVue,
  type JobSujetVue,
  type JourCalendrier,
} from "./calendrier-donnees";

/** Un jour de Paris vers sa fenêtre UTC large (± 1 jour) : le tri exact se fait ensuite en Paris. */
function borneUtc(jour: string, decalageJours: number): Date {
  const d = new Date(`${jour}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + decalageJours);
  return d;
}

/**
 * Calendrier de `debut` à `fin` (jours de Paris « AAAA-MM-JJ », bornes incluses).
 * `maintenant` n'est pas lu : il est reçu pour rester testable et pour que l'appelant fige un seul instant.
 */
export async function lireCalendrier(
  debut: string,
  fin: string,
  maintenant: Date,
): Promise<ReadonlyArray<JourCalendrier>> {
  void maintenant;
  const sujets = PLAN_COMPLET.filter((s) => s.jourCible >= debut && s.jourCible <= fin);
  const ids = sujets.map((s) => `${PREFIXE_CLE_PLAN_365}${s.id}`);

  const [articlesBruts, jobs] = await Promise.all([
    prisma.article
      .findMany({
        where: {
          status: "published",
          publishedAt: { gte: borneUtc(debut, -1), lt: borneUtc(fin, 2) },
        },
        select: {
          id: true,
          publishedAt: true,
          isNews: true,
          translations: {
            where: { locale: "fr" },
            select: { title: true },
            take: 1,
          },
        },
        orderBy: { publishedAt: "asc" },
        take: 2000,
      })
      .catch(() => []),
    ids.length === 0
      ? Promise.resolve([])
      : prisma.contentGenJob
          .findMany({
            where: { idempotencyKey: { in: ids } },
            select: { id: true, idempotencyKey: true, status: true },
          })
          .catch(() => []),
  ]);

  const articles: ArticlePublieVue[] = [];
  for (const a of articlesBruts) {
    if (!a.publishedAt) continue;
    articles.push({
      id: a.id,
      titre: a.translations[0]?.title ?? "Sans titre",
      publishedAt: a.publishedAt,
      isNews: a.isNews,
    });
  }

  const jobsParSujet = new Map<string, JobSujetVue>();
  for (const j of jobs) {
    jobsParSujet.set(j.idempotencyKey.slice(PREFIXE_CLE_PLAN_365.length), {
      id: j.id,
      status: j.status,
    });
  }

  return construireCalendrier({ debut, fin, articles, sujets, jobsParSujet });
}
