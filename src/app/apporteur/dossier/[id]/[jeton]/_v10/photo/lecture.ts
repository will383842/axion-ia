import "server-only";
// Lecture de l'écran « Ma photo » (DS-18) : ce que l'apporteur voit de SA photo. Une fiche, repérée par l'identifiant
// du dossier déjà prouvé par le lien : aucune photo d'une autre personne n'est lisible ici. Ni nom, ni chemin, ni jeton.

import { prisma } from "@/lib/prisma";
import {
  EXAMEN_ABANDON_MS,
  etatPhotoEspace,
  type EtatPhotoEspace,
} from "@/server/equipe/photo-auto/etats";
import { lireHistoriquePhotos } from "@/server/equipe/photo-auto/circuit";

export interface VuePhoto {
  aFiche: boolean;
  aPhoto: boolean;
  etat: EtatPhotoEspace;
  aPrecedente: boolean;
  pagePubliee: boolean;
}

/** Lit l'état de la photo du dossier. `recent` : le résultat qu'on vient d'obtenir (lu dans l'adresse, liste fermée). */
export async function lireVuePhoto(
  dossierId: string,
  recent: EtatPhotoEspace | null,
  maintenant: Date = new Date(),
): Promise<VuePhoto> {
  const fiche = await prisma.teamMember.findUnique({
    where: { apporteurReseauId: dossierId },
    select: {
      id: true,
      status: true,
      photoUrl256: true,
      photoEffaceeAt: true,
      erasureRequestedAt: true,
    },
  });
  if (!fiche) {
    return {
      aFiche: false,
      aPhoto: false,
      etat: "sans_photo",
      aPrecedente: false,
      pagePubliee: false,
    };
  }
  const aPhoto = !!fiche.photoUrl256 && !fiche.photoEffaceeAt && !fiche.erasureRequestedAt;
  const lignes = await lireHistoriquePhotos(fiche.id);
  const derniere = lignes[0] ?? null;
  const enCours =
    derniere?.etat === "en_examen" &&
    maintenant.getTime() - derniere.creeAt.getTime() < EXAMEN_ABANDON_MS;
  let etat = etatPhotoEspace({
    aPhoto,
    derniere: derniere
      ? {
          etat: derniere.etat as never,
          retraitOrigine: derniere.retraitOrigine as "personne" | "console" | null,
          raisonNonPublication: derniere.raisonNonPublication as never,
        }
      : null,
    enCours,
    recente: false,
  });
  // Le résultat qu'on vient d'obtenir l'emporte, sauf si une vérification est réellement en route.
  if (recent && etat !== "verification_en_cours") etat = recent;
  // « Éligible au retour » (etats.ts) : précédente, ou retirée par la personne ; verdict acquis. Le circuit
  // revérifie les fichiers au moment du retour.
  const precedente = await prisma.teamMemberPhoto.findFirst({
    where: {
      memberId: fiche.id,
      examenVerdict: { in: ["ok", "humain"] },
      OR: [{ etat: "precedente" }, { etat: "retiree", retraitOrigine: "personne" }],
    },
    select: { id: true },
  });
  return {
    aFiche: true,
    aPhoto,
    etat,
    aPrecedente: precedente !== null,
    pagePubliee: fiche.status === "publie",
  };
}
