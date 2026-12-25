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
import { imagesDeService } from "@/content/galerie/images-par-service";
import { IMAGES_MASQUEES } from "@/content/galerie/images-masquees";
import { SANS_IMAGES_RETIREES } from "@/lib/galerie/images-retirees";
import { SANS_IMAGES_MASQUEES } from "@/lib/galerie/sans-masquees";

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
        AND: [SANS_IMAGES_RETIREES, SANS_IMAGES_MASQUEES],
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

/** Image de galerie proposée sur une page de service. */
export interface FicheService {
  readonly slug: string;
  readonly alt: string;
  readonly src: string;
  readonly width: number;
  readonly height: number;
}

export interface CandidatService {
  module: string | null;
  filePath: string;
  width: number;
  height: number;
  targetCity: string | null;
  geoPlacename: string | null;
  translations: ReadonlyArray<CandidateTr & { alt: string }>;
}

/**
 * Fonction pure : garde au plus `n` fiches, dans l'ordre reçu, indexables (même prédicat que la
 * page), jamais une image cachée, jamais un logo (droits réservés), seulement des fichiers
 * locaux dont les dimensions sont connues.
 */
export function choisirFichesService(
  images: ReadonlyArray<CandidatService>,
  n: number,
  masquees: ReadonlySet<string> = new Set(IMAGES_MASQUEES.map((m) => m.slug)),
): FicheService[] {
  const retenues: FicheService[] = [];
  for (const image of images) {
    if (retenues.length >= n) break;
    if (image.module === "logo" || image.module === "ville") continue;
    if (!image.filePath || image.filePath.startsWith("/image-bank")) continue;
    if (!(image.width > 0) || !(image.height > 0)) continue;
    const fr = image.translations.find((t) => t.languageCode === "fr");
    if (!fr || masquees.has(fr.slug) || !isGalleryPageIndexable("fr", fr, image)) continue;
    retenues.push({
      slug: fr.slug,
      alt: fr.alt,
      src: image.filePath.startsWith("/") ? image.filePath : `/${image.filePath}`,
      width: image.width,
      height: image.height,
    });
  }
  return retenues;
}

/**
 * 3 ou 4 fiches indexables des modules donnés, ou `[]` (base indisponible, build stub).
 * Les images préférées du service sortent en tête, dans l'ordre de sa liste ; les écartées ne
 * sortent jamais (`images-par-service.ts`). Sans liste : la base décide, en une seule requête.
 */
export async function fichesGaleriePourService(
  modules: ReadonlyArray<string>,
  n = 4,
): Promise<FicheService[]> {
  const service = imagesDeService(modules);
  const filtres = {
    module: { in: [...modules] },
    isActive: true,
    deletedAt: null,
    publishedAt: { not: null },
    AND: [SANS_IMAGES_RETIREES, SANS_IMAGES_MASQUEES],
  };
  /** Fiches publiées en français, restreintes aux `slugs` s'ils sont donnés. */
  const lire = (slugs?: ReadonlyArray<string>) =>
    prisma.imageAsset.findMany({
      where: {
        ...filtres,
        translations: {
          some: {
            languageCode: "fr",
            isPublished: true,
            ...(slugs ? { slug: { in: [...slugs] } } : {}),
          },
        },
      },
      select: {
        module: true,
        filePath: true,
        width: true,
        height: true,
        targetCity: true,
        geoPlacename: true,
        translations: {
          where: { languageCode: "fr", isPublished: true },
          select: { languageCode: true, slug: true, alt: true, description: true, aiSummary: true },
        },
      },
      orderBy: [{ isFeatured: "desc" }, { publishedAt: "desc" }, { slug: "asc" }],
      take: 40,
    });
  try {
    if (!service) return choisirFichesService(await lire(), n);

    // Requête à part : une préférée peut être au-delà des 40 premières du module.
    const rang = (image: CandidatService) =>
      service.preferees.indexOf(
        image.translations.find((t) => t.languageCode === "fr")?.slug ?? "",
      );
    const preferees = [...(await lire(service.preferees))].sort((a, b) => rang(a) - rang(b));
    const retenues = choisirFichesService(preferees, n);
    if (retenues.length >= n) return retenues;

    const dejaVues = new Set([...service.ecartees, ...retenues.map((f) => f.slug)]);
    const complement = choisirFichesService(await lire(), 40).filter((f) => !dejaVues.has(f.slug));
    return [...retenues, ...complement].slice(0, n);
  } catch {
    return [];
  }
}
