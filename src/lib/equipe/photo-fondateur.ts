/**
 * Banque figée des portraits officiels de Williams Jullin pour le bloc « Qui dirige Axion-IA.com »
 * des pages de collaborateurs. Décision de Will : la photo varie d'un collaborateur à l'autre, mais
 * reste TOUJOURS la même pour un collaborateur donné (ni au rechargement, ni d'un déploiement à l'autre).
 *
 * Choix par « rendezvous hashing » (highest random weight) : pour chaque photo, poids = hash(clé + id),
 * la plus lourde gagne. Pur : pas de hasard, pas de date. Ajouter une photo ne déplace que ~1/(n+1)
 * des pages. ⚠️ Ne jamais renommer un `id`, ne jamais en retirer : ajouter à la fin seulement.
 * Les fichiers viennent de `scripts/equipe/convertir-portraits-fondateur.mts`.
 */

import { FOUNDER } from "@/lib/brand";
import { WILLIAMS_PHOTO } from "@/lib/seo/williams-person";

import {
  PHOTOS_FONDATEUR,
  choisirPhotoParHachage,
  type PhotoFondateur,
} from "./photo-fondateur-banque";

export { PHOTOS_FONDATEUR, choisirPhotoParHachage, type PhotoFondateur };

/** Portrait officiel n° 15 : la page de Williams, le hub et le cas « pas de clé ». */
export const PHOTO_FONDATEUR_PAR_DEFAUT: PhotoFondateur = Object.freeze({
  id: PHOTOS_FONDATEUR[5]!.id,
  src800: WILLIAMS_PHOTO,
  src400: WILLIAMS_PHOTO,
  alt: `Portrait de ${FOUNDER.fullName}, fondateur et dirigeant d'Axion-IA.com`,
});

/** Photo de Williams pour la page d'un collaborateur (clé = slug). Sans clé : portrait n° 15. */
export function photoFondateurPour(cle?: string | null): PhotoFondateur {
  if (!cle) return PHOTO_FONDATEUR_PAR_DEFAUT;
  return choisirPhotoParHachage(cle, PHOTOS_FONDATEUR);
}
