/**
 * Espace de la personne : sa page PROVISOIRE est-elle en ligne ? Sert à offrir « Retirer ma page du site »
 * dans le bloc « Ma page web » de l'accueil (le texte de la case promet ce retrait « depuis mon espace »).
 * Lecture seule ; une panne de lecture ne propose rien (le reste de l'accueil est inchangé).
 */
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { exclusionsCommunesPage } from "./page-equipe-eligibilite";
import { lireFicheProvisoire } from "@/lib/equipe/provisoire-lecture";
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

/**
 * L'adresse (slug) de la page provisoire de cette personne si elle est EN LIGNE, sinon `null`. La réponse passe par
 * le lecteur public (`lireFicheProvisoire`) : interrupteur, accord, préavis, démission, 90 jours, dossier signé. On
 * ne dit donc « votre page est en ligne » avec son lien que si l'adresse répond vraiment au public.
 */
export async function slugPageProvisoireEnLigne(apporteurId: string): Promise<string | null> {
  try {
    const m = await prisma.teamMember.findUnique({
      where: { apporteurReseauId: apporteurId },
      select: { slug: true },
    });
    if (!m) return null;
    const fiche = await lireFicheProvisoire(m.slug);
    return fiche ? fiche.slug : null;
  } catch {
    return null;
  }
}

/**
 * « Ma page sur le site » est-elle proposable depuis l'espace ? Oui seulement si `equipe.accord_provisoire_signature`
 * est allumé, si la personne n'a pas déjà un accord actif, si aucune fiche n'est liée à son dossier (une fiche
 * existante, en ligne ou retirée, ne se recrée pas) et si le dossier n'est pas en préavis, résilié, effacé ou retiré
 * (mêmes exclusions que `creerPageProvisoire` : sinon l'accord serait enregistré pour une page qui ne sera jamais
 * créée, et l'écran le promettrait). Le refus de page (B2e) ne bloque pas : l'accord donné ici est un NOUVEL accord
 * explicite, `enregistrerAccordProvisoire` lève alors le refus (avec trace) ; sans accord, le refus reste. Lecture seule ;
 * au moindre doute ou panne : non.
 */
export async function surLeSiteProposable(apporteurId: string): Promise<boolean> {
  try {
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.accordProvisoireSignature))) return false;
    const [accord, fiche, exclusion] = await Promise.all([
      prisma.apporteurPageProvisoireAccord.findUnique({
        where: { apporteurId },
        select: { retireAt: true },
      }),
      prisma.teamMember.findUnique({
        where: { apporteurReseauId: apporteurId },
        select: { id: true },
      }),
      exclusionsCommunesPage(apporteurId),
    ]);
    if (exclusion !== null && exclusion !== "refus") return false;
    return (accord === null || accord.retireAt !== null) && fiche === null;
  } catch {
    return false;
  }
}
