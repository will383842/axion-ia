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

/**
 * Alt d'une photo Unsplash après le rôle « alt ». La description d'Unsplash est TOUJOURS en
 * anglais, même quand la détection ne le voit pas (« white plastic 4 layer rack ») : si le rôle
 * ne l'a pas reformulée, on ne la garde pas. Aucun appel en plus.
 */
export function altPhotoBanque(reformule: string, altFournisseur: string, titre: string): string {
  return altImagePourLocale(
    reformule.trim() === altFournisseur.trim() ? "" : reformule,
    titre,
    "fr",
  );
}

/** Alt de la hero choisie : règle Unsplash ci-dessus ; la banque interne a déjà un alt français. */
export function altImageDeHero(
  hero: { readonly source: string; readonly alt: string },
  reformule: string,
  titre: string,
): string {
  return hero.source === "unsplash"
    ? altPhotoBanque(reformule, hero.alt, titre)
    : altImagePourLocale(reformule, titre, "fr");
}
