// Lectures de la page Photos (lot A2). SERVEUR seulement. Chaque lecture tolère l'échec
// (`null` → « indisponible », jamais 0).

import "server-only";
import { prisma } from "@/lib/prisma";
import { countHeroBackfillTargets } from "@/server/content-gen/images/backfill-hero";
import { resolveAdminThumbSrc } from "@/server/image-bank/utils/paths";

export const NOMBRE_VIGNETTES = 24;

export interface Vignette {
  readonly id: string;
  readonly src: string | null;
  readonly description: string;
  readonly credit: string;
}

export interface LecturePhotos {
  readonly dernieres: ReadonlyArray<Vignette> | null;
  readonly total: number | null;
  /** Articles en ligne sans photo (compte seul : aucune recherche Unsplash à l'affichage). */
  readonly sansPhoto: number | null;
}

async function lireDernieres(): Promise<Vignette[]> {
  const lignes = await prisma.imageAsset.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
    take: NOMBRE_VIGNETTES,
    select: {
      id: true,
      thumbnailPath: true,
      filePath: true,
      photographerName: true,
      copyrightHolder: true,
      translations: { where: { languageCode: "fr" }, select: { alt: true }, take: 1 },
    },
  });
  return lignes.map((l) => ({
    id: l.id,
    src: resolveAdminThumbSrc(l),
    description: l.translations[0]?.alt ?? "Photo sans description",
    credit: l.photographerName ? `Photo : ${l.photographerName}` : `© ${l.copyrightHolder}`,
  }));
}

export async function lirePhotos(): Promise<LecturePhotos> {
  const [dernieres, total, sansPhoto] = await Promise.all([
    lireDernieres().catch(() => null),
    prisma.imageAsset.count({ where: { deletedAt: null } }).catch(() => null),
    countHeroBackfillTargets(false).catch(() => null),
  ]);
  return { dernieres, total, sansPhoto };
}
