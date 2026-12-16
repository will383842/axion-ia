/**
 * Hub `/galerie` : les images MASQUÉES (noindex, `images-masquees.ts`) ne figurent ni dans
 * les sections, ni dans les vues « voir tout », ni dans le JSON-LD du hub (décision du fondateur,
 * décembre 2026). Leur fiche reste en ligne en `noindex` et le lien direct marche ; rien n'est
 * supprimé en base. Fragment `AND` de `buildWhere`.
 */
import type { Prisma } from "../../../prisma/generated/client";
import { IMAGES_MASQUEES } from "@/content/galerie/images-masquees";

export const SLUGS_IMAGES_MASQUEES: ReadonlyArray<string> = IMAGES_MASQUEES.map((i) => i.slug);

export const SANS_IMAGES_MASQUEES: Prisma.ImageAssetWhereInput = {
  translations: { none: { slug: { in: [...SLUGS_IMAGES_MASQUEES] } } },
};
