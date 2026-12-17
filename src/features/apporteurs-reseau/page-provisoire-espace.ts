/**
 * Espace de la personne : sa page PROVISOIRE est-elle en ligne ? Sert à offrir « Retirer ma page du site »
 * dans le bloc « Ma page web » de l'accueil (le texte de la case promet ce retrait « depuis mon espace »).
 * Lecture seule ; une panne de lecture ne propose rien (le reste de l'accueil est inchangé).
 */
import { prisma } from "@/lib/prisma";

import { STATUTS_PARCOURS_PROVISOIRE } from "./page-provisoire-regles";

export async function pageProvisoireEnLigne(apporteurId: string): Promise<boolean> {
  try {
    const m = await prisma.teamMember.findUnique({
      where: { apporteurReseauId: apporteurId },
      select: { status: true, provisoireEnLigneAt: true },
    });
    // Pas de condition sur `showOnMap` : le point de carte peut manquer (aucune coordonnée) ou avoir été masqué
    // alors que l'adresse de la page répond encore. Proposer le retrait d'une page déjà invisible est sans
    // risque ; le cacher pendant qu'elle est publique trahirait la promesse « depuis mon espace ».
    return !!m && STATUTS_PARCOURS_PROVISOIRE.has(m.status) && m.provisoireEnLigneAt !== null;
  } catch {
    return false;
  }
}
