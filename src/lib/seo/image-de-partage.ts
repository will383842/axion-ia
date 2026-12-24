/**
 * Image principale d'une page SANS photo au manifeste (IMAGES-151) : son image de partage, celle de
 * `og:image`. Elle n'entre ni dans `PAGE_IMAGES_MANIFEST` ni dans les plans d'images.
 *
 * Aucune licence n'est annoncée : ces cartes peuvent contenir une photo de tiers (cartes des
 * secteurs). Aucune adresse n'est écrite ici : elle vient toujours des métadonnées de la page, ou
 * du même calcul qu'elles (`imageDePartageParDefaut`, dans `lib/seo.ts`).
 */
import type { Metadata } from "next";

export interface ImageDePartage {
  url: string;
  /** Texte alternatif de l'aperçu : le même que `og:image:alt`. */
  alt: string;
  width?: number;
  height?: number;
}

/** L'image `og:image` des métadonnées d'une page, ou `null` si elles n'en portent pas. */
export function imageDePartageDesMetadonnees(meta: Metadata): ImageDePartage | null {
  const images = meta.openGraph?.images;
  const premiere = Array.isArray(images) ? images[0] : images;
  if (!premiere || typeof premiere !== "object" || premiere instanceof URL) return null;
  const { url, alt, width, height } = premiere;
  if (!url || !alt) return null;
  return {
    url: String(url),
    alt,
    ...(typeof width === "number" && typeof height === "number" ? { width, height } : {}),
  };
}

// Chemin seul : l'adresse peut porter une version (`?v=2`) ; la base sert aux adresses relatives.
const estJpeg = (url: string) => new URL(url, "https://axion-ia.com").pathname.endsWith(".jpg");

/** Nœud `ImageObject` d'une image de partage (sans `@context` : à placer dans un `@graph`). */
export function noeudImageDePartage(image: ImageDePartage) {
  return {
    "@type": "ImageObject",
    "@id": `${image.url}#image`,
    contentUrl: image.url,
    url: image.url,
    name: image.alt,
    description: image.alt,
    ...(image.width !== undefined ? { width: image.width, height: image.height } : {}),
    // La carte `/api/og` sort en PNG ou en JPEG selon son poids : format annoncé pour les fichiers seuls.
    ...(estJpeg(image.url) ? { encodingFormat: "image/jpeg" } : {}),
    representativeOfPage: true,
    inLanguage: "fr",
  } as const;
}

/**
 * Pour une page dont le JSON-LD principal est construit ailleurs (corps v2027) : complète le nœud
 * de page (même `@id`, les deux sont fusionnés par les moteurs) avec `primaryImageOfPage`, et
 * déclare l'`ImageObject`.
 */
export function jsonLdImagePrincipaleDePartage(
  meta: Metadata,
  page: { id: string; type: "WebPage" | "CollectionPage" },
) {
  const image = imageDePartageDesMetadonnees(meta);
  if (!image) return null;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": page.type,
        "@id": page.id,
        primaryImageOfPage: { "@id": `${image.url}#image` },
      },
      noeudImageDePartage(image),
    ],
  };
}
