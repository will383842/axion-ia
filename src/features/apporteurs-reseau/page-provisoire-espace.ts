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
      select: { status: true, provisoireEnLigneAt: true, showOnMap: true },
    });
    return (
      !!m &&
      STATUTS_PARCOURS_PROVISOIRE.has(m.status) &&
      m.provisoireEnLigneAt !== null &&
      m.showOnMap
    );
  } catch {
    return false;
  }
}
