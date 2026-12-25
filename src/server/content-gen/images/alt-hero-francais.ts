/**
 * MIN-1 : alt français de la hero d'une NOUVELLE génération (depot-io uniquement).
 * Volontairement hors de `selectHeroImage`, que `backfill-hero.ts` appelle sur des articles déjà
 * publiés : rien de rétroactif.
 */
import { altImagePourLocale } from "@/lib/image-alt-fr";

export function altHeroFrancais(
  altSource: string,
  entree: { readonly titre?: string; readonly primaryKeyword?: string },
): string {
  const titre = (entree.titre ?? "").trim() || (entree.primaryKeyword ?? "").trim() || "article";
  return altImagePourLocale(altSource, titre, "fr");
}
