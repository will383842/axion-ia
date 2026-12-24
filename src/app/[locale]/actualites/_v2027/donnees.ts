import { prisma } from "@/lib/prisma";
import { altFrOuNull } from "@/lib/image-alt-fr";
import { sansDocumentsInternes } from "@/server/content-gen/shared/sans-documents-internes";
import { sansPhotoCachee } from "@/lib/galerie/photo-article-cachee";

/** Nombre de brèves listées : celui de l'ancienne page (aucune brève ne perd son lien depuis le hub). */
export const HUB_TAKE = 48;

export interface BreveListee {
  slug: string;
  title: string;
  excerpt: string | null;
  publishedAt: Date | null;
  readingTime: number | null;
  featuredImage: string | null;
  featuredImageAlt: string | null;
  photographerName: string | null;
  photographerUrl: string | null;
  newsCategory: string | null;
  categorySlug: string | null;
  sourceName: string | null;
}

/** Même requête que l'ancienne page (`isNews`, publié, palier 1 indexable), plus la rubrique et la source. */
export async function brevesPubliees(): Promise<BreveListee[]> {
  try {
    const rows = await prisma.article.findMany({
      where: { status: "published", isNews: true, indexationTier: "tier_1_indexable" },
      orderBy: { publishedAt: "desc" },
      take: HUB_TAKE,
      select: {
        publishedAt: true,
        readingTime: true,
        featuredImage: true,
        featuredImageAltFr: true,
        featuredImagePhotographerName: true,
        featuredImagePhotographerUrl: true,
        newsCategory: true,
        newsSourceName: true,
        category: { select: { slug: true } },
        translations: {
          where: { locale: "fr" },
          select: { slug: true, title: true, excerpt: true },
          take: 1,
        },
      },
    });
    return rows
      .map(sansPhotoCachee)
      .map((r) => {
        const t = r.translations[0];
        if (!t || !t.slug) return null;
        return {
          slug: t.slug,
          title: t.title,
          excerpt: t.excerpt == null ? null : sansDocumentsInternes(t.excerpt),
          publishedAt: r.publishedAt,
          readingTime: r.readingTime,
          featuredImage: r.featuredImage,
          featuredImageAlt: altFrOuNull(r.featuredImageAltFr, t.title),
          photographerName: r.featuredImagePhotographerName,
          photographerUrl: r.featuredImagePhotographerUrl,
          newsCategory: r.newsCategory,
          categorySlug: r.category?.slug ?? null,
          sourceName: r.newsSourceName,
        };
      })
      .filter((x): x is BreveListee => x !== null);
  } catch {
    // Table absente (amorçage) ou URLs stub du build : liste vide, comme l'ancienne page.
    return [];
  }
}

/** Nombre de brèves publiées : 0 = la liste reste en « noindex, follow » (anti soft-404), comme avant. */
export async function nombreDeBreves(): Promise<number> {
  try {
    return await prisma.article.count({
      where: { status: "published", isNews: true, indexationTier: "tier_1_indexable" },
    });
  } catch {
    return 0;
  }
}
