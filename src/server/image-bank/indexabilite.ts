/**
 * Règle d'indexation d'une page galerie `/galerie/[slug]`, partagée entre la
 * page (`generateMetadata`) et les plans du site d'images.
 *
 * Source unique : si la page est en `noindex`, le plan du site ne doit pas
 * l'annoncer (audit S2-1, `docs/pilotage-seo-geo/S2-TRI-INDEXATION.md`).
 */

import { imageEstMasquee } from "@/content/galerie/images-masquees";
import { principaleDe } from "@/content/galerie/images-jumelles";
import { VILLES_INDEXEES } from "@/content/villes/villes-indexees";

/** Champs de l'image qui décident de la règle « ville ». */
export interface ImageVille {
  module: string | null;
  targetCity: string | null;
  geoPlacename: string | null;
}

/** Slug de la ville d'une image (« Lyon, France » → `lyon`), ou `null`. */
export function slugVilleImage({
  targetCity,
  geoPlacename,
}: Pick<ImageVille, "targetCity" | "geoPlacename">): string | null {
  const nom = (targetCity ?? geoPlacename)?.split(",")[0] ?? "";
  const slug = nom
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || null;
}

/** Une image du module « ville » ne s'indexe que si la page de sa ville est indexée. */
export function villeImageIndexable(image: ImageVille): boolean {
  if (image.module !== "ville") return true;
  const slug = slugVilleImage(image);
  return slug !== null && VILLES_INDEXEES.has(slug);
}

/**
 * Vrai si la traduction porte assez de contenu unique pour mériter l'indexation
 * (anti-doorway). Bar volontairement basse : toute image correctement enrichie
 * la franchit ; seules les images encore au stade placeholder sont exclues.
 */
export function hasSubstantiveContent(tr: {
  description?: string | null;
  aiSummary?: string | null;
}): boolean {
  return (tr.description?.trim().length ?? 0) >= 100 || (tr.aiSummary?.trim().length ?? 0) >= 100;
}

/**
 * Vrai si la page galerie de cette locale est indexable : seul le FR l'est
 * (l'EN est désactivé, 301 → FR), la traduction doit être substantielle ET, pour
 * une image de ville, la page de cette ville doit être indexée, ET l'image ne doit
 * pas figurer dans `IMAGES_MASQUEES` (défauts graves, G9-10e).
 */
export function isGalleryPageIndexable(
  locale: string,
  tr: { slug?: string | null; description?: string | null; aiSummary?: string | null },
  image: ImageVille,
): boolean {
  return (
    locale === "fr" &&
    hasSubstantiveContent(tr) &&
    villeImageIndexable(image) &&
    !imageEstMasquee(tr.slug)
  );
}

/** Ce qu'il faut savoir d'une fiche française pour juger si une jumelle peut pointer vers elle. */
export interface FichePrincipale {
  slug: string;
  description: string | null;
  aiSummary: string | null;
  image: ImageVille;
}

/**
 * Fiche vers laquelle pointe la canonique de `slug` (image jumelle, `images-jumelles.ts`), ou `null`
 * si la fiche est sa propre canonique : image non jumelle, principale absente, dépubliée ou `noindex`.
 * `lire` ne rend que des fiches françaises PUBLIÉES. La page lit la base, le plan du site ses lignes :
 * les deux suivent donc la même règle.
 */
export async function slugCanoniqueJumelle(
  slug: string,
  lire: (slug: string) => Promise<FichePrincipale | null> | FichePrincipale | null,
): Promise<string | null> {
  const principale = principaleDe(slug);
  if (!principale) return null;
  const fiche = await lire(principale);
  return fiche && isGalleryPageIndexable("fr", fiche, fiche.image) ? principale : null;
}
