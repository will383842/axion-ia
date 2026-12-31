import { photoMontrable, sansPhotoCachee } from "@/lib/galerie/photo-article-cachee";
import { prisma } from "@/lib/prisma";
import { sansDocumentsInternes } from "@/server/content-gen/shared/sans-documents-internes";

/** La brève publiée, lue pour la page publique ET pour la fiche de la console (mêmes données). */
export async function chargerActualitePubliee(slug: string) {
  const translation = await prisma.articleTranslation.findFirst({
    where: {
      locale: "fr",
      slug,
      article: {
        isNews: true,
        status: "published",
      },
    },
    include: {
      article: {
        include: { author: true, category: true },
      },
    },
  });
  if (!translation) return translation;
  // Toutes les sorties publiques de la brève (corps, chapô, description, TL;DR, point clé) :
  // aucune mention d'un document interne. La FAQ passe par `parseFaqItems`.
  const net = (v: string | null): string | null => (v ? sansDocumentsInternes(v) : v);
  return {
    ...translation,
    // Une image cachée de la banque n'est jamais rendue (page, partage, données structurées).
    ogImage: photoMontrable(translation.ogImage),
    body: sansDocumentsInternes(translation.body),
    bodyText: net(translation.bodyText),
    excerpt: net(translation.excerpt),
    metaDescription: net(translation.metaDescription),
    article: {
      ...sansPhotoCachee(translation.article),
      keyTakeaway: net(translation.article.keyTakeaway),
      expertQuoteText: net(translation.article.expertQuoteText),
    },
  };
}
