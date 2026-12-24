/**
 * Un article déjà publié peut porter une image de la banque qui a été CACHÉE depuis
 * (`images-masquees.ts`). À la LECTURE seulement, on la retire : l'article se comporte alors
 * comme un article sans image (illustration de rubrique). Rien n'est écrit en base.
 *
 * Le lien se fait par le nom du fichier : les images de la banque semées sont servies sous
 * `images/<slug>.webp` (ou `.avif`, `-thumb.webp`). Un fichier peut porter l'ANCIEN slug
 * (renommage ou doublon G9-3) : on regarde aussi la fiche qui le remplace.
 * Limite : une image ajoutée par la console (`/image-bank/<id>/…`) ne porte pas son slug.
 */
import { imageEstMasquee } from "@/content/galerie/images-masquees";

import { cibleSlugGalerie } from "./redirections-g9-3";

const FICHIER_BANQUE =
  /^(?:(?:https?:)?\/\/(?:www\.)?axion-ia\.com)?\/?images\/([a-z0-9-]+?)(?:-thumb)?\.(?:webp|avif|jpe?g|png)(?:[?#].*)?$/i;

/** Vrai si cette adresse d'image est celle d'une image cachée de la banque. */
export function photoEstCachee(src: string | null | undefined): boolean {
  const slug = src ? FICHIER_BANQUE.exec(src.trim())?.[1] : undefined;
  if (!slug) return false;
  return imageEstMasquee(slug) || imageEstMasquee(cibleSlugGalerie(slug));
}

/** L'adresse telle quelle, ou `null` si l'image est cachée. */
export function photoMontrable<T extends string | null | undefined>(src: T): T | null {
  return photoEstCachee(src) ? null : src;
}

/** La ligne d'article telle quelle, ou sans sa photo (ni alt ni crédit) si elle est cachée. */
export function sansPhotoCachee<T>(article: T): T {
  const src = (article as { featuredImage?: string | null } | null | undefined)?.featuredImage;
  if (!photoEstCachee(src)) return article;
  const copie: Record<string, unknown> = { ...(article as object), featuredImage: null };
  for (const champ of [
    "featuredImageAltFr",
    "featuredImageAltEn",
    "featuredImagePhotographerName",
    "featuredImagePhotographerUrl",
  ]) {
    if (champ in copie) copie[champ] = null;
  }
  return copie as T;
}
