// Images retirées de la galerie publique : SEUL fichier source de vérité.
// Décision du fondateur : l'image n'est pas voulue sur le site. Aucune écriture ni
// suppression en base : la base peut encore porter la ligne (ou un vieux semis la
// recréer), mais plus aucune surface publique ne la lit, et son ancienne adresse
// répond par une 301 vers le hub (voir `redirections-g9-3.ts`, appelé par `src/proxy.ts`).
// Module PUR (aucun import à l'exécution) : compatible runtime edge.
// Garde : `src/lib/galerie/__tests__/images-retirees.spec.ts`.
import type { Prisma } from "../../../prisma/generated/client";

/** Slugs (identiques en fr et en) des images retirées. Ajouter ici, nulle part ailleurs. */
export const SLUGS_IMAGES_RETIREES: readonly string[] = [
  "axion-ia-williams-jullin-portrait-salle-de-reunion",
  "williams-jullin-reunion-de-travail-en-salle-de-reunion",
];

export function estImageRetiree(slug: string): boolean {
  return SLUGS_IMAGES_RETIREES.includes(slug);
}

/** Destination de toute adresse retirée (hub de la galerie). */
export const DESTINATION_IMAGE_RETIREE = "/fr/galerie";

/** Fragment `where` d'`ImageAsset` : exclut les images retirées (à poser dans un `AND`). */
export const SANS_IMAGES_RETIREES: Prisma.ImageAssetWhereInput = {
  translations: { none: { slug: { in: [...SLUGS_IMAGES_RETIREES] } } },
};

/** Fragment `where` d'`ImageAssetTranslation` : exclut les slugs retirés. */
export const TRADUCTION_SANS_RETIREES: Prisma.ImageAssetTranslationWhereInput = {
  slug: { notIn: [...SLUGS_IMAGES_RETIREES] },
};
