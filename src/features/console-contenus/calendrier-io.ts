// Lecture du calendrier (base de données). Lecture seule, aucune écriture.
// L'assemblage est dans `calendrier-donnees.ts` (pur, testé).
// Aucune erreur n'est avalée : une panne de base remonte à `error.tsx` de la console.

import "server-only";
import { prisma } from "@/lib/prisma";
import { lirePlanEffectif } from "@/server/content-gen/plan-365/jours-deplaces-io";
import { PREFIXE_CLE_PLAN_365 } from "@/server/content-gen/plan-365/plan-365";
import {
  construireCalendrier,
  construireSansDate,
  estSansDate,
  type ArticlePublieVue,
  type ElementCalendrier,
  type JobSujetVue,
  type JourCalendrier,
} from "./calendrier-donnees";

/** Un jour de Paris vers sa fenêtre UTC large (± 1 jour) : le tri exact se fait ensuite en Paris. */
function borneUtc(jour: string, decalageJours: number): Date {
  const d = new Date(`${jour}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + decalageJours);
  return d;
}

async function lireJobsParSujet(
  sujets: ReadonlyArray<{ readonly id: string }>,
): Promise<ReadonlyMap<string, JobSujetVue>> {
  const jobsParSujet = new Map<string, JobSujetVue>();
  if (sujets.length === 0) return jobsParSujet;
  const jobs = await prisma.contentGenJob.findMany({
    where: { idempotencyKey: { in: sujets.map((s) => `${PREFIXE_CLE_PLAN_365}${s.id}`) } },
    select: {
      id: true,
      idempotencyKey: true,
      status: true,
      reviewQueue: { select: { status: true } },
    },
  });
  for (const j of jobs) {
    jobsParSujet.set(j.idempotencyKey.slice(PREFIXE_CLE_PLAN_365.length), {
      id: j.id,
      status: j.status,
      reviewStatus: j.reviewQueue?.status ?? null,
    });
  }
  return jobsParSujet;
}

/** Les titres sans date, dans l'ordre de la liste, quel que soit le mois affiché. Lecture seule. */
export async function lireSansDate(): Promise<ReadonlyArray<ElementCalendrier>> {
  // `n` : le rang dans la liste, celui que suit le worker pour les titres prioritaires.
  const sujets = (await lirePlanEffectif()).filter(estSansDate).sort((a, b) => a.n - b.n);
  return construireSansDate(sujets, await lireJobsParSujet(sujets));
}

/**
 * Calendrier de `debut` à `fin` (jours de Paris « AAAA-MM-JJ », bornes incluses).
 * La famille d'un article publié se lit sur le job qui l'a écrit (`Article.generatedByJobId`) :
 * `contentType` et `anchorVilleSlug` sont sur `ContentGenJob`, pas sur `Article`.
 */
export async function lireCalendrier(
  debut: string,
  fin: string,
): Promise<ReadonlyArray<JourCalendrier>> {
  // Plan effectif : la date déplacée depuis la console, la même que celle que lit le worker.
  const plan = await lirePlanEffectif();
  const sujets = plan.filter((s) => s.jourCible >= debut && s.jourCible <= fin && !estSansDate(s));

  const [articlesBruts, jobsParSujet] = await Promise.all([
    prisma.article.findMany({
      where: {
        status: "published",
        publishedAt: { gte: borneUtc(debut, -1), lt: borneUtc(fin, 2) },
      },
      select: {
        id: true,
        publishedAt: true,
        isNews: true,
        generatedByJobId: true,
        translations: {
          where: { locale: "fr" },
          select: { title: true },
          take: 1,
        },
      },
      orderBy: { publishedAt: "asc" },
      take: 2000,
    }),
    lireJobsParSujet(sujets),
  ]);

  const idsJobsArticles = [
    ...new Set(articlesBruts.map((a) => a.generatedByJobId).filter((x): x is string => !!x)),
  ];
  const jobsArticles =
    idsJobsArticles.length === 0
      ? []
      : await prisma.contentGenJob.findMany({
          where: { id: { in: idsJobsArticles } },
          select: { id: true, contentType: true, anchorVilleSlug: true },
        });
  const jobParId = new Map(jobsArticles.map((j) => [j.id, j]));

  const articles: ArticlePublieVue[] = [];
  for (const a of articlesBruts) {
    if (!a.publishedAt) continue;
    const jobLie = a.generatedByJobId ? jobParId.get(a.generatedByJobId) : undefined;
    articles.push({
      id: a.id,
      titre: a.translations[0]?.title ?? "Sans titre",
      publishedAt: a.publishedAt,
      isNews: a.isNews,
      // Sans job lié : repli (famille par `isNews` seulement, sinon « guide »).
      contentType: jobLie?.contentType ?? null,
      anchorVilleSlug: jobLie?.anchorVilleSlug ?? null,
    });
  }

  return construireCalendrier({ debut, fin, articles, sujets, jobsParSujet });
}
