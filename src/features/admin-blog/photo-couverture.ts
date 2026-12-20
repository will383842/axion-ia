/**
 * F131 — photo de couverture changée à la main : l'URL, le crédit du photographe et le texte
 * alternatif voyagent ENSEMBLE. Avant, seule l'URL était écrite : l'ancien photographe et l'ancien
 * alt restaient (faux crédit), ou la photo était enregistrée mais jamais montrée (la page publique
 * n'affiche une photo Unsplash qu'avec un crédit complet).
 *
 * Module pur : aucune entrée-sortie.
 */
import { altEstAnglais } from "@/lib/image-alt-fr";
import { estUrlPhotoUnsplash, estUrlPhotographeUnsplash } from "@/lib/images/photo-unsplash";

export interface PhotoEnBase {
  readonly url: string | null;
}

export interface PhotoSaisie {
  readonly url: string;
  readonly photographe: string;
  readonly lienPhotographe: string;
  readonly alt: string;
}

export interface EcriturePhoto {
  readonly featuredImage: string | null;
  readonly featuredImageAltFr: string | null;
  readonly featuredImageAltEn: string | null;
  readonly featuredImagePhotographerName: string | null;
  readonly featuredImagePhotographerUrl: string | null;
}

export type DecisionPhoto =
  | { readonly ok: true; readonly ecrire: EcriturePhoto | null }
  | { readonly ok: false; readonly error: string };

const RIEN_ENREGISTRE = "Rien n'a été enregistré.";

/**
 * `ecrire: null` = l'URL n'a pas changé : aucun champ photo ne bouge (un article existant dont la
 * photo n'a pas de crédit reste enregistrable). URL changée : tous les champs photo sont écrits
 * ensemble, ou rien (refus avec message).
 */
export function decidePhotoCouverture(
  enBase: PhotoEnBase | null,
  saisie: PhotoSaisie,
): DecisionPhoto {
  const nouvelle = saisie.url.trim();
  const ancienne = (enBase?.url ?? "").trim();
  if (nouvelle === ancienne) return { ok: true, ecrire: null };

  const alt = saisie.alt.trim();
  if (!nouvelle) {
    return {
      ok: true,
      ecrire: {
        featuredImage: null,
        featuredImageAltFr: null,
        featuredImageAltEn: null,
        featuredImagePhotographerName: null,
        featuredImagePhotographerUrl: null,
      },
    };
  }

  if (!estUrlPhotoUnsplash(nouvelle)) {
    // Pas une photo Unsplash : l'ancien crédit n'a plus lieu d'être ; l'alt saisi est gardé.
    return {
      ok: true,
      ecrire: {
        featuredImage: nouvelle,
        featuredImageAltFr: alt || null,
        featuredImageAltEn: null,
        featuredImagePhotographerName: null,
        featuredImagePhotographerUrl: null,
      },
    };
  }

  const nom = saisie.photographe.trim();
  const lien = saisie.lienPhotographe.trim();
  if (!nom) {
    return {
      ok: false,
      error: `Une photo Unsplash exige le nom du photographe. ${RIEN_ENREGISTRE}`,
    };
  }
  if (!estUrlPhotographeUnsplash(lien)) {
    return {
      ok: false,
      error: `Une photo Unsplash exige le lien de la page du photographe (https://unsplash.com/@…). ${RIEN_ENREGISTRE}`,
    };
  }
  if (!alt) {
    return {
      ok: false,
      error: `Une photo Unsplash exige un texte alternatif en français. ${RIEN_ENREGISTRE}`,
    };
  }
  if (altEstAnglais(alt)) {
    return {
      ok: false,
      error: `Le texte alternatif de la photo doit être en français. ${RIEN_ENREGISTRE}`,
    };
  }
  return {
    ok: true,
    ecrire: {
      featuredImage: nouvelle,
      featuredImageAltFr: alt,
      featuredImageAltEn: null,
      featuredImagePhotographerName: nom,
      featuredImagePhotographerUrl: lien,
    },
  };
}
