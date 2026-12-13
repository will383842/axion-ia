/**
 * « Ma page » v2 — reprise de la photo déjà déposée dans l'espace de la personne.
 *
 * La photo de l'espace est une `PieceApporteur` de type « photo » (dernière non remplacée, non purgée ; octets
 * chiffrés au repos). Ce module ne la MODIFIE ni ne la SUPPRIME jamais : il la LIT, pour la proposer en aperçu et,
 * si la personne la garde, la faire passer par les MÊMES contrôles qu'une photo déposée (taille, type, réduction,
 * examen) — c'est `enregistrerBrouillon` / `demanderMaPage` qui les appliquent, pas ce module.
 *
 * Règle de sécurité : la pièce est toujours relue ICI, par `apporteurId` (le dossier du lien vérifié), jamais par un
 * identifiant venu du formulaire.
 */

import { prisma } from "@/lib/prisma";

import { lireContenuPiece } from "./pieces-chiffrement";

/** Valeurs du choix radio du formulaire. */
export const CHOIX_GARDER_PHOTO_ESPACE = "garder";
export const CHAMP_PHOTO_ESPACE = "photoEspace";

/** La photo courante de l'espace, DE CE DOSSIER : dernière version, ni remplacée ni purgée, octets présents. */
export async function lirePhotoEspace(
  apporteurId: string,
): Promise<{ id: string; typeMime: string; octets: Buffer } | null> {
  const p = await prisma.pieceApporteur.findFirst({
    where: { apporteurId, type: "photo", remplaceeAt: null, purgeeAt: null },
    orderBy: { deposeeAt: "desc" },
    select: { id: true, typeMime: true, contenu: { select: { octets: true } } },
  });
  if (!p?.contenu) return null;
  try {
    return {
      id: p.id,
      typeMime: p.typeMime,
      octets: Buffer.from(lireContenuPiece(p.contenu.octets)),
    };
  } catch {
    return null;
  }
}

/** Vrai si la fiche de page porte déjà une photo utilisable (ni retirée, ni à refaire). */
export function ficheAUnePhotoUtilisable(vue: { aUnePhoto: boolean; etat: string }): boolean {
  return vue.aUnePhoto && vue.etat !== "retiree" && vue.etat !== "photo_a_refaire";
}

/**
 * La reprise est proposée seulement si la personne n'a NI photo au brouillon NI photo sur sa fiche, et a une photo
 * courante dans son espace.
 */
export async function reprisePhotoEspaceProposee(e: {
  apporteurId: string;
  brouillonAUnePhoto: boolean;
  ficheAUnePhoto: boolean;
}): Promise<boolean> {
  if (e.brouillonAUnePhoto || e.ficheAUnePhoto) return false;
  return (await lirePhotoEspace(e.apporteurId)) !== null;
}

/**
 * Les octets à utiliser comme photo si la personne a choisi de garder celle de l'espace. `null` : pas de reprise
 * (autre choix, fichier déposé, photo déjà au brouillon ou sur la fiche, ou plus de photo d'espace valable).
 */
export async function photoEspaceAReprendre(e: {
  apporteurId: string;
  choix: FormDataEntryValue | null;
  photoDeposee: Buffer | null;
  brouillonAUnePhoto: boolean;
  ficheAUnePhoto: boolean;
}): Promise<Buffer | null> {
  if (e.choix !== CHOIX_GARDER_PHOTO_ESPACE) return null;
  if (e.photoDeposee !== null) return null; // changer : le fichier déposé l'emporte
  if (e.brouillonAUnePhoto || e.ficheAUnePhoto) return null;
  return (await lirePhotoEspace(e.apporteurId))?.octets ?? null;
}
