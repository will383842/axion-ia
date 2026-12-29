import "server-only";
// Lecture de l'écran « Ma photo » (DS-18) : ce que l'apporteur voit de SA photo. Une fiche, repérée par l'identifiant
// du dossier déjà prouvé par le lien : aucune photo d'une autre personne n'est lisible ici. Ni nom, ni chemin, ni jeton.

import { prisma } from "@/lib/prisma";
import { photoAutoActive } from "@/server/equipe/interrupteurs";
import type { TEXTES_PHOTOS_RECENTES_V10 } from "../textes-v10/photo";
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
  /** Axion-IA.com a retiré la dernière photo et la photo précédente a été remise (retrait depuis la console, DS-25). */
  retireeParAxionRemise: boolean;
  /** Interrupteur `equipe.photo_auto` : éteint, le circuit refuse tout envoi et tout retour. */
  changementOuvert: boolean;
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
      photoKind: true,
      photoEtat: true,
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
      retireeParAxionRemise: false,
      changementOuvert: false,
    };
  }
  const changementOuvert = await photoAutoActive();
  // Une photo « masquée » (retirée par la console : `photoEtat` à « aucune ») n'est plus une photo, même si un reste
  // d'adresse traîne : seule la photo réelle et validée (état posé par le circuit) compte.
  const aPhoto =
    !!fiche.photoUrl256 &&
    fiche.photoKind === "reelle" &&
    fiche.photoEtat === "validee" &&
    !fiche.photoEffaceeAt &&
    !fiche.erasureRequestedAt;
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
  // Changement fermé : aucun état qui invite à réessayer ne doit rester affiché.
  if (!changementOuvert && !["retiree_par_moi", "retiree_par_axion"].includes(etat))
    etat = aPhoto ? "photo_en_place" : "sans_photo";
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
  // Retrait console + photo précédente remise : la photo en place a été publiée APRÈS le retrait (même instant au
  // plus tôt). Un retrait console d'une photo « précédente » laisse, lui, la photo en place plus ancienne que lui.
  const enPlace = lignes.find((l) => l.etat === "publiee") ?? null;
  const retireeParAxionRemise =
    aPhoto &&
    derniere?.etat === "retiree" &&
    derniere.retraitOrigine === "console" &&
    !!derniere.retireeAt &&
    !!enPlace?.publieeAt &&
    enPlace.publieeAt.getTime() >= derniere.retireeAt.getTime();
  return {
    aFiche: true,
    aPhoto,
    etat,
    aPrecedente: precedente !== null,
    pagePubliee: fiche.status === "publie",
    retireeParAxionRemise,
    changementOuvert,
  };
}

export interface PhotoRecente {
  /** Clé de liste (aucun identifiant de photo : l'indice suffit). */
  rang: number;
  etat: keyof typeof TEXTES_PHOTOS_RECENTES_V10.etats;
  date: Date;
}

const NB_RECENTES = 10;

/** Les dernières photos de SA fiche (état et date seulement). Pas de fiche ou pas de photo : liste vide. */
export async function lirePhotosRecentes(dossierId: string): Promise<PhotoRecente[]> {
  const fiche = await prisma.teamMember.findUnique({
    where: { apporteurReseauId: dossierId },
    select: { id: true },
  });
  if (!fiche) return [];
  const connus = ["publiee", "precedente", "retiree", "refusee", "non_publiee", "en_examen"];
  const lignes = await lireHistoriquePhotos(fiche.id);
  return lignes.slice(0, NB_RECENTES).map((l, rang) => ({
    rang,
    etat: (connus.includes(l.etat) ? l.etat : "autre") as PhotoRecente["etat"],
    date: l.retireeAt ?? l.publieeAt ?? l.creeAt,
  }));
}
