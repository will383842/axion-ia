/**
 * Hub `/galerie` : les images MASQUÉES (noindex, `images-masquees.ts`) ne figurent ni dans
 * les sections, ni dans les vues « voir tout », ni dans le JSON-LD du hub (décision du fondateur,
 * décembre 2026). Leur fiche reste en ligne en `noindex` et le lien direct marche ; rien n'est
 * supprimé en base. Fragment `AND` de `buildWhere`.
 */
import type { Prisma } from "../../../prisma/generated/client";
import { IMAGES_MASQUEES } from "@/content/galerie/images-masquees";
import { PREFIXES_PHOTOS_FONDATEUR } from "@/content/galerie/photos-fondateur-hors-google";

export const SLUGS_IMAGES_MASQUEES: ReadonlyArray<string> = IMAGES_MASQUEES.map((i) => i.slug);

/**
 * Photos du fondateur (règle par préfixe, toutes langues) : hors du hub, de llms.txt et des
 * blocs « images liées ». Fragment `AND` d'`ImageAsset`.
 */
export const SANS_PHOTOS_FONDATEUR_HORS_GOOGLE: Prisma.ImageAssetWhereInput = {
  translations: {
    none: { OR: PREFIXES_PHOTOS_FONDATEUR.map((p) => ({ slug: { startsWith: p } })) },
  },
};

export const SANS_IMAGES_MASQUEES: Prisma.ImageAssetWhereInput = {
  AND: [
    { translations: { none: { slug: { in: [...SLUGS_IMAGES_MASQUEES] } } } },
    SANS_PHOTOS_FONDATEUR_HORS_GOOGLE,
  ],
};
