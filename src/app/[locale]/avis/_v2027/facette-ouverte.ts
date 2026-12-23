import { FACET_MIN_COUNT } from "@/lib/reviews/config";
import { avisPublies } from "@/server/reviews/presence";
import { getPublishedReviews, type ReviewFilters } from "@/server/reviews/queries";

/**
 * État d'une facette pour ses métadonnées : mêmes règles que la page (avis allumés et seuil atteint). Base en panne :
 * fermée, comme la page. Rend aussi le nom accentué de la ville, lu sur le dernier avis publié.
 */
export async function etatFacette(
  filtre: Pick<ReviewFilters, "citySlug" | "departmentCode" | "clientSector" | "offre">,
): Promise<{ ouverte: boolean; ville: string | null }> {
  try {
    if (!(await avisPublies())) return { ouverte: false, ville: null };
    const { total, items } = await getPublishedReviews({ ...filtre, pageSize: 1 });
    return { ouverte: total >= FACET_MIN_COUNT, ville: items[0]?.cityName ?? null };
  } catch {
    return { ouverte: false, ville: null };
  }
}
