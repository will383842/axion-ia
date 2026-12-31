/**
 * Image de partage (Open Graph) d'une fiche d'équipe, et métadonnées de sa page `/contact`.
 * Module PUR : partagé par la fiche et par `/fr/equipe/<slug>/contact`.
 */
import type { Metadata } from "next";
import { SITE_URL } from "@/lib/seo";

/**
 * Adresse de l'image de partage d'une fiche. `?v=` = version de la photo (8 premiers caractères du jeton,
 * lus dans l'adresse lisible de la photo) : elle change à chaque nouvelle photo. `photoValideeAt` n'est pas
 * exposé à cet endroit (retiré par `sansChampsDeValidation`) ; sans photo lisible, pas de `?v=`.
 */
export function urlImagePartageEquipe(slug: string, srcPhoto: string | undefined): string {
  const base = `${SITE_URL}/api/og/equipe/${slug}`;
  const version = srcPhoto
    ? /-([a-f0-9]{8})-(?:1024|640|256)\.(?:webp|avif)$/.exec(srcPhoto)?.[1]
    : null;
  return version ? `${base}?v=${version}` : base;
}

/**
 * Page `/fr/equipe/<slug>/contact` (noindex) : le canonical pointe vers ELLE-MÊME, `og:url` aussi, et
 * l'image de partage est celle de la FICHE (jamais celle du hub ni la carte par défaut). Pas d'`hreflang` :
 * une page noindex n'a pas d'alternative à déclarer.
 * `imageDediee: false` (page provisoire) : `/api/og/equipe/<slug>` ne sert que les membres publiés, les images
 * déjà produites sont gardées.
 */
export function metaContactEquipe(
  meta: Metadata,
  fiche: { slug: string; photoSrc?: string | undefined; alt: string; imageDediee?: boolean },
): Metadata {
  const url = `${SITE_URL}/fr/equipe/${fiche.slug}/contact`;
  const commun = {
    ...meta,
    alternates: { canonical: `/fr/equipe/${fiche.slug}/contact` },
    openGraph: { ...meta.openGraph, url },
  };
  if (fiche.imageDediee === false) return commun;
  const image = {
    url: urlImagePartageEquipe(fiche.slug, fiche.photoSrc),
    width: 1200,
    height: 630,
    alt: fiche.alt,
  };
  return {
    ...commun,
    openGraph: { ...commun.openGraph, images: [image] },
    twitter: { ...meta.twitter, images: [image] } as Metadata["twitter"],
  };
}
