/**
 * Plan 365 — la page citée par un doublon est-elle encore publiée ? (lectures Prisma, sans migration)
 *
 * Un sujet écarté pour `doublon_publie` porte, en fin de motif, le repère ` [page=genre:slug]`
 * (`quality/garde-doublon-sujet`). Ici on relit l'état de cette page, pour que la reprise remette
 * en jeu un sujet dont la page citée a été dépubliée. Échec FERMÉ : dans le doute (lecture en
 * erreur), les jobs restent intacts, donc non repris.
 */

import { FAQ_ARTICLE_EN_LIGNE } from "@/lib/knowledge/faq-article-en-ligne";
import { prisma } from "@/lib/prisma";
import { lirePageCitee } from "../quality/garde-doublon-sujet";
import type { JobPlanVue } from "./reprise";

const MOTIF_DOUBLON_PUBLIE = "plan365_doublon_publie";

export async function enrichirPagesCitees(jobs: JobPlanVue[]): Promise<JobPlanVue[]> {
  const reperes = new Map<string, NonNullable<ReturnType<typeof lirePageCitee>>>();
  for (const j of jobs) {
    const msg = j.errorMessage ?? "";
    if (j.status !== "cancelled" || !msg.startsWith(MOTIF_DOUBLON_PUBLIE)) continue;
    const page = lirePageCitee(msg);
    if (page) reperes.set(j.id, page);
  }
  if (reperes.size === 0) return jobs;

  try {
    const slugs = (genre: "article" | "faq") => [
      ...new Set([...reperes.values()].filter((p) => p.genre === genre).map((p) => p.slug)),
    ];
    const slugsArticles = slugs("article");
    const slugsFaq = slugs("faq");
    const [articles, historique, faq] = await Promise.all([
      slugsArticles.length
        ? prisma.articleTranslation.findMany({
            where: { locale: "fr", slug: { in: slugsArticles }, article: { status: "published" } },
            select: { slug: true },
          })
        : Promise.resolve([]),
      // Un slug redirigé compte comme encore publié.
      slugsArticles.length
        ? prisma.articleSlugHistory.findMany({
            where: { oldLocale: "fr", oldSlug: { in: slugsArticles } },
            select: { oldSlug: true },
          })
        : Promise.resolve([]),
      slugsFaq.length
        ? prisma.fAQ.findMany({
            where: { status: "published", slug: { in: slugsFaq }, AND: [FAQ_ARTICLE_EN_LIGNE] },
            select: { slug: true },
          })
        : Promise.resolve([]),
    ]);
    const publiesArticles = new Set([
      ...articles.map((a) => a.slug),
      ...historique.map((h) => h.oldSlug),
    ]);
    const publiesFaq = new Set(faq.map((f) => f.slug));
    return jobs.map((j) => {
      const page = reperes.get(j.id);
      if (!page) return j;
      const encore = (page.genre === "faq" ? publiesFaq : publiesArticles).has(page.slug);
      return { ...j, pageCiteePubliee: encore };
    });
  } catch (e) {
    console.warn(
      JSON.stringify({
        event: "plan365.pages_citees_illisibles",
        erreur: e instanceof Error ? e.message : String(e),
      }),
    );
    return jobs;
  }
}
