/**
 * Liste des redirections 301 que le proxy peut appliquer (K10), servie par `/api/interne/redirections`.
 * Séparée du pilotage SEO : le site public n'importe rien de la console (garde `isolation.spec.ts`).
 */
import type { PrismaClient } from "../../../prisma/generated/client";
import { resolveArticleRoute } from "@/server/content-gen/blog/resolve-article-route";
import {
  couplePermis,
  MAX_REDIRECTIONS,
  sansChaine,
  type RedirectionServie,
} from "@/lib/seo/redirections-regles";

const slugDe = (chemin: string): string => chemin.slice(chemin.lastIndexOf("/") + 1);

/** Parmi ces adresses, celles d'un article publié (`tous`) et celles servies sous `/fr/blog/` (`blog`). */
export async function articlesPublies(
  prisma: Pick<PrismaClient, "articleTranslation">,
  chemins: ReadonlyArray<string>,
): Promise<{ readonly tous: ReadonlySet<string>; readonly blog: ReadonlySet<string> }> {
  const lignes = await prisma.articleTranslation.findMany({
    where: {
      locale: "fr",
      slug: { in: [...new Set(chemins.map(slugDe))] },
      article: { status: "published" },
    },
    select: { slug: true, article: { select: { isNews: true, templateVariant: true } } },
  });
  const chemin = (l: { slug: string }): string => `/fr/blog/${l.slug}`;
  return {
    tous: new Set(lignes.map(chemin)),
    blog: new Set(
      lignes
        .filter((l) => resolveArticleRoute({ ...l.article, slug: l.slug }) === "blog")
        .map(chemin),
    ),
  };
}

/**
 * Ce que le proxy peut appliquer MAINTENANT : actives, sans chaîne, source sans article publié et
 * arrivée publiée. Une page republiée ou dépubliée sort donc de la liste toute seule. Lève en cas de panne.
 */
export async function listerRedirectionsServies(
  prisma: Pick<PrismaClient, "seoRedirection" | "articleTranslation">,
): Promise<RedirectionServie[]> {
  const actives = await prisma.seoRedirection.findMany({
    where: { etat: "active" },
    orderBy: { creeLe: "desc" },
    take: MAX_REDIRECTIONS,
    select: { source: true, cible: true },
  });
  const permises = sansChaine(actives.filter((l) => couplePermis(l.source, l.cible)));
  if (permises.length === 0) return [];
  const publies = await articlesPublies(
    prisma,
    permises.flatMap((l) => [l.source, l.cible]),
  );
  return permises
    .filter((l) => !publies.tous.has(l.source) && publies.blog.has(l.cible))
    .map(({ source, cible }) => ({ source, cible }));
}
