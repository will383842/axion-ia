/** Lecture des titres et métas déjà pris (autres articles, FR). Séparé du module pur. */
import { prisma } from "@/lib/prisma";
import {
  candidatsMetas,
  cleUnicite,
  type MetasEntree,
  type MetasPrises,
} from "./metas-publication";

/**
 * Cherche parmi les autres articles FR les valeurs que `preparerMetas` peut écrire (brutes, coupées,
 * replis). Comparaison exacte en base, puis par `cleUnicite` : un doublon qui ne diffère que par
 * la casse ou la ponctuation n'est pas vu (limite connue).
 */
export async function lireMetasPrises(
  entree: MetasEntree,
  articleIdExclu?: string | null,
): Promise<MetasPrises> {
  const candidats = candidatsMetas(entree);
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
