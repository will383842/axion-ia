/**
 * Images dont la fiche `/galerie/[slug]` est en `noindex` : les listes publiques (hub, vues, aperçu
 * presse, `listGallery`) ne les lient plus. Même règle que la page (`isGalleryPageIndexable`), jugée
 * sur le texte de la langue listée ; rien n'est supprimé en base et les fiches restent servies.
 *
 * L'exclusion se fait DANS la requête (`id notIn`) : pagination et compteurs restent justes.
 */
import { prisma } from "@/lib/prisma";
import { isGalleryPageIndexable } from "@/server/image-bank/indexabilite";
import type { ImageBankLocale } from "@/server/image-bank/constants";

export async function idsFichesNoindex(lang: ImageBankLocale): Promise<string[]> {
  const lignes = await prisma.imageAsset.findMany({
    where: { deletedAt: null, isActive: true, publishedAt: { not: null } },
    select: {
      id: true,
      module: true,
      targetCity: true,
      geoPlacename: true,
      translations: {
        where: { languageCode: lang },
        take: 1,
        select: { slug: true, description: true, aiSummary: true },
      },
    },
  });
  // « fr » : hors français toute fiche est `noindex` ; on juge ici le texte et la ville, pas la langue.
  return (lignes ?? [])
    .filter((l) => !isGalleryPageIndexable("fr", l.translations?.[0] ?? {}, l))
    .map((l) => l.id);
}
