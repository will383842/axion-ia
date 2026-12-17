/** Lecture des titres et métas déjà pris (autres articles, FR). Séparé du module pur. */
import { prisma } from "@/lib/prisma";
import { cleUnicite, type MetasPrises } from "./metas-publication";

export async function lireMetasPrises(
  candidats: {
    titres: readonly string[];
    metaTitres: readonly string[];
    metaDescriptions: readonly string[];
  },
  articleIdExclu?: string | null,
): Promise<MetasPrises> {
  const lignes = await prisma.articleTranslation.findMany({
    where: {
      locale: "fr",
      ...(articleIdExclu ? { articleId: { not: articleIdExclu } } : {}),
      OR: [
        { title: { in: candidats.titres.filter(Boolean) as string[] } },
        { metaTitle: { in: candidats.metaTitres.filter(Boolean) as string[] } },
        { metaDescription: { in: candidats.metaDescriptions.filter(Boolean) as string[] } },
      ],
    },
    select: { title: true, metaTitle: true, metaDescription: true },
    take: 200,
  });
  return {
    titres: new Set(lignes.map((l) => cleUnicite(l.title))),
    metaTitres: new Set(lignes.flatMap((l) => (l.metaTitle ? [cleUnicite(l.metaTitle)] : []))),
    metaDescriptions: new Set(
      lignes.flatMap((l) => (l.metaDescription ? [cleUnicite(l.metaDescription)] : [])),
    ),
  };
}
