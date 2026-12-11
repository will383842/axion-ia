/**
 * G3 — liens croisés page ville → fiche galerie de sa propre image.
 *
 * Lecture seule. Ne rend un lien que si la fiche est INDEXABLE (même prédicat que la page
 * `/galerie/[slug]` et le plan du site d'images : `isGalleryPageIndexable`), pour ne jamais
 * pointer vers une page `noindex`. Au build (`DATABASE_URL` stub, ADR 0026) la lecture rend
 * `[]` : aucun lien, l'ISR le pose ensuite. Toute erreur de base → pas de lien, jamais de 500.
 */
import { prisma } from "@/lib/prisma";
import { isGalleryPageIndexable, slugVilleImage } from "./indexabilite";
import { SANS_IMAGES_RETIREES } from "@/lib/galerie/images-retirees";

interface CandidateTr {
  languageCode: string;
  slug: string;
  description: string | null;
  aiSummary: string | null;
}
export interface CandidateImage {
  module: string | null;
  targetCity: string | null;
  geoPlacename: string | null;
  translations: ReadonlyArray<CandidateTr>;
}

/** Slug FR de la fiche indexable de la ville `villeSlug`, ou `null`. Fonction pure. */
export function choisirFicheVille(
  images: ReadonlyArray<CandidateImage>,
  villeSlug: string,
): string | null {
  for (const image of images) {
    if (image.module !== "ville" || slugVilleImage(image) !== villeSlug) continue;
    const fr = image.translations.find((t) => t.languageCode === "fr");
    if (fr && isGalleryPageIndexable("fr", fr, image)) return fr.slug;
  }
  return null;
}

/** Fiche galerie de l'image propre à une ville, ou `null` (absente, non indexable, base indisponible). */
export async function ficheGalerieDeVille(
  villeSlug: string,
  villeNom: string,
): Promise<string | null> {
  try {
    const images = await prisma.imageAsset.findMany({
      where: {
        module: "ville",
        isActive: true,
        deletedAt: null,
        publishedAt: { not: null },
        AND: [SANS_IMAGES_RETIREES],
        OR: [
          { targetCity: { startsWith: villeNom, mode: "insensitive" } },
          { geoPlacename: { startsWith: villeNom, mode: "insensitive" } },
        ],
        translations: { some: { languageCode: "fr", isPublished: true } },
      },
      select: {
        module: true,
        targetCity: true,
        geoPlacename: true,
        translations: {
          where: { languageCode: "fr", isPublished: true },
          select: { languageCode: true, slug: true, description: true, aiSummary: true },
        },
      },
      orderBy: [{ isFeatured: "desc" }, { publishedAt: "desc" }],
      take: 10,
    });
    return choisirFicheVille(images, villeSlug);
  } catch {
    return null;
  }
}
