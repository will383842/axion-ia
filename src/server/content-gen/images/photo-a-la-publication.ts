/**
 * Rattrapage à la publication : la photo n'était cherchée qu'une fois, à la génération ou au dépôt
 * (quota atteint, panne, rien de libre) ; l'article sortait ensuite sans photo pour toujours.
 * Jamais bloquant : `null` = l'article sort sans photo.
 */
import { altImageDeHero } from "./alt-hero-francais";
import { selectHeroImage } from "./select-hero-image";

export async function photoALaPublication(e: {
  readonly jobId: string;
  readonly contentType: string;
  readonly motCle: string;
  readonly titre: string;
}): Promise<{
  url: string;
  alt: string;
  photographerName: string | null;
  photographerUrl: string | null;
} | null> {
  try {
    const hero = await selectHeroImage({
      jobId: e.jobId,
      contentType: e.contentType,
      primaryKeyword: e.motCle || e.titre,
    });
    if (!hero) return null;
    return {
      url: hero.url,
      alt: altImageDeHero(hero, hero.alt, e.titre || e.motCle),
      photographerName: hero.photographerName,
      photographerUrl: hero.photographerUrl,
    };
  } catch {
    return null;
  }
}
