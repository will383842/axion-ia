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

export interface PhotoFondateur {
  /** Identifiant stable (entre dans le hachage : ne jamais le changer). */
  readonly id: string;
  /** Carré 800 × 800 (AVIF). */
  readonly src800: string;
  /** Carré 400 × 400 (AVIF). */
  readonly src400: string;
  readonly alt: string;
}

const DOSSIER = "/illustrations/equipe-fondateur";

function photo(numero: number, alt: string): PhotoFondateur {
  const base = `${DOSSIER}/williams-jullin-portrait-${numero}`;
  return Object.freeze({
    id: `portrait-${numero}`,
    src800: `${base}-800.avif`,
    src400: `${base}-400.avif`,
    alt,
  });
}

/** Liste ordonnée et figée. Le portrait officiel n° 15 (veste beige) est la photo par défaut. */
export const PHOTOS_FONDATEUR: readonly PhotoFondateur[] = Object.freeze([
  photo(
    10,
    "Portrait de Williams Jullin, fondateur d'Axion-IA.com, chemise bleue au bord de la mer",
  ),
  photo(
    11,
    "Portrait de Williams Jullin, fondateur d'Axion-IA.com, chemise bleue, accoudé à un muret de pierre fleuri",
  ),
  photo(
    12,
    "Portrait de Williams Jullin, fondateur d'Axion-IA.com, chemise blanche, à son bureau devant un ordinateur",
  ),
  photo(
    13,
    "Portrait de Williams Jullin, fondateur d'Axion-IA.com, chemise bleu nuit, devant des lauriers-roses",
  ),
  photo(
    14,
    "Portrait de Williams Jullin, fondateur d'Axion-IA.com, chemise vert sauge, sur une terrasse en pierre",
  ),
  photo(15, "Portrait de Williams Jullin, fondateur d'Axion-IA.com, veste beige, dans un jardin"),
]);

/** Portrait officiel n° 15 : la page de Williams, le hub et le cas « pas de clé ». */
export const PHOTO_FONDATEUR_PAR_DEFAUT: PhotoFondateur = Object.freeze({
  id: PHOTOS_FONDATEUR[5]!.id,
  src800: WILLIAMS_PHOTO,
  src400: WILLIAMS_PHOTO,
  alt: `Portrait de ${FOUNDER.fullName}, fondateur et dirigeant d'Axion-IA.com`,
});

/** Hachage 53 bits (cyrb53) : stable, sans dépendance, bien réparti. */
function hacher(texte: string): number {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < texte.length; i += 1) {
    const c = texte.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** Rendezvous hashing sur une liste donnée (exportée pour tester l'ajout d'une photo). */
export function choisirPhotoParHachage<T extends { readonly id: string }>(
  cle: string,
  liste: readonly T[],
): T {
  let gagnante = liste[0]!;
  let meilleur = -1;
  for (const p of liste) {
    const poids = hacher(`${cle}|${p.id}`);
    if (poids > meilleur) {
      meilleur = poids;
      gagnante = p;
    }
  }
  return gagnante;
}

/** Photo de Williams pour la page d'un collaborateur (clé = slug). Sans clé : portrait n° 15. */
export function photoFondateurPour(cle?: string | null): PhotoFondateur {
  if (!cle) return PHOTO_FONDATEUR_PAR_DEFAUT;
  return choisirPhotoParHachage(cle, PHOTOS_FONDATEUR);
}
