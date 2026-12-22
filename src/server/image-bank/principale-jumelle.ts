import { cache } from "react";

import { TRADUCTION_SANS_RETIREES } from "@/lib/galerie/images-retirees";
import { prisma } from "@/lib/prisma";

import { slugCanoniqueJumelle } from "./indexabilite";

/**
 * Slug de la fiche principale EN LIGNE d'une image jumelle (`images-jumelles.ts`), sinon `null` :
 * la fiche est alors sa propre canonique. Aucune lecture en base pour une image ordinaire.
 * Mêmes filtres que le plan du site d'images (publiée, active, non retirée, indexable).
 * Une panne de cette lecture ne fait jamais tomber la page de la jumelle. Mémorisée par requête :
 * les métadonnées et le corps de la page partagent la même réponse.
 */
export const lirePrincipaleJumelle = cache(async (slugFr: string): Promise<string | null> => {
  try {
    return await slugCanoniqueJumelle(slugFr, (slug) =>
      prisma.imageAssetTranslation.findFirst({
        where: {
          slug,
          languageCode: "fr",
          isPublished: true,
          image: { isActive: true, deletedAt: null, publishedAt: { not: null } },
          AND: [TRADUCTION_SANS_RETIREES],
        },
        select: {
          slug: true,
          description: true,
          aiSummary: true,
          image: { select: { module: true, targetCity: true, geoPlacename: true } },
        },
      }),
    );
  } catch (err) {
    console.warn("[image-bank] lecture de l'image principale impossible :", err);
    return null;
  }
});
