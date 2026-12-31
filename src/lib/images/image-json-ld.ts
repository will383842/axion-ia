/**
 * Champs « image » du JSON-LD d'un article (blog, actualité, guide) : un seul calcul pour les
 * trois pages, pour que l'alt et le crédit photo du JSON-LD soient ceux de la page visible.
 *
 * Module pur : aucune entrée-sortie, aucun JavaScript client.
 */
import { altImageArticle } from "@/lib/image-alt-fr";
import { estUrlPhotoUnsplash, photoAffichable } from "@/lib/images/photo-unsplash";

export const URL_LICENCE_UNSPLASH = "https://unsplash.com/license";

export interface ImageJsonLdChamps {
  readonly imageUrl: string;
  readonly imageAlt: string;
  readonly imageCreditText?: string;
  readonly imageLicenseUrl?: string;
  readonly imageAcquireLicensePage?: string;
  readonly imagePhotographe?: { readonly name: string; readonly url?: string };
}

/**
 * `null` quand la page ne montre pas cette photo (Unsplash sans crédit complet) ou n'en a pas.
 * Le crédit n'est émis que pour une photo Unsplash : un ancien nom de photographe resté sur un
 * article dont l'image est autre ne produit jamais de faux crédit.
 */
export function champsImageJsonLd(entree: {
  readonly src: string | null | undefined;
  readonly alt: string | null | undefined;
  readonly titre: string;
  readonly locale: "fr" | "en";
  readonly photographerName: string | null | undefined;
  readonly photographerUrl: string | null | undefined;
  readonly siteUrl: string;
}): ImageJsonLdChamps | null {
  const src = (entree.src ?? "").trim();
  if (!src) return null;
  const unsplash = estUrlPhotoUnsplash(src);
  if (
    unsplash &&
    !photoAffichable(src, { nom: entree.photographerName, url: entree.photographerUrl })
  ) {
    return null;
  }
  const imageUrl = src.startsWith("http")
    ? src
    : `${entree.siteUrl}${src.startsWith("/") ? "" : "/"}${src}`;
  const nom = (entree.photographerName ?? "").trim();
  const profil = (entree.photographerUrl ?? "").trim();
  return {
    imageUrl,
    imageAlt: altImageArticle(entree.alt, entree.titre, entree.locale),
    ...(unsplash && nom
      ? {
          imageCreditText: `Photo : ${nom} / Unsplash`,
          imageLicenseUrl: URL_LICENCE_UNSPLASH,
          imageAcquireLicensePage: URL_LICENCE_UNSPLASH,
          imagePhotographe: { name: nom, ...(profil ? { url: profil } : {}) },
        }
      : {}),
  };
}
