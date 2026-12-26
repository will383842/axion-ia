/**
 * Lecture de l'offre de priorité pour l'espace de l'apporteur, par `lireGarde` du dépôt. Interrupteur
 * `equipe.garde_demandes` éteint : seules les demandes qui relèvent DÉJÀ du régime sont lues (une offre déjà posée reste
 * prenable jusqu'à son heure limite, décision A) ; les autres gardent l'ancienne vue telle quelle. Colonne ou table
 * absente : on ne garde rien, jamais d'exception.
 */
import { prisma } from "@/lib/prisma";
import { lireGarde, REGIME_GARDE } from "@/server/equipe/demandes/garde-repository";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import type { DemandeEspace } from "./types";

export async function gardeAllumee(): Promise<boolean> {
  try {
    return await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes);
  } catch {
    return false;
  }
}

/** Le rappel avant la fin d'une offre d'APPEL part sous `equipe.e_mails_demande_appel` (A2). Doute : non. */
export async function rappelAppelAllume(): Promise<boolean> {
  try {
    return await interrupteurEquipeActif(CLES_EQUIPE.emailsDemandeAppel);
  } catch {
    return false;
  }
}

/** Retire les coordonnées du client (verdict n° 2, R2 : échouer fermé). */
export function sansCoordonneesClient(d: DemandeEspace): DemandeEspace {
  const nu = { ...d, contactNom: null, telephone: null, email: null, message: null };
  // La carte « appel réel » perd aussi ses coordonnées : elle ne montre jamais ce que les champs à plat taisent.
  return d.appel ? { ...nu, appel: { ...d.appel, coordonnees: null } } : nu;
}

/** Cette personne a-t-elle au moins une demande du régime « appel_v4 » transmise ? Doute ou erreur : non. */
export async function existeDemandeAppel(apporteurId: string): Promise<boolean> {
  try {
    const n = await prisma.teamMemberDemande.count({
      where: { apporteurId, regime: "appel_v4", transmiseAt: { not: null } },
    });
    return n > 0;
  } catch {
    return false;
  }
}

/**
 * Ajoute `garde` aux demandes du régime. Interrupteur éteint : la liste revient telle quelle (les coordonnées d'une
 * demande du régime sont déjà masquées à la lecture, `lecture.ts`). Erreur de lecture : on ÉCHOUE FERMÉ, la demande
 * qu'on n'a pas pu qualifier perd ses coordonnées (jamais l'inverse).
 */
export async function avecGardes(demandes: DemandeEspace[]): Promise<DemandeEspace[]> {
  if (demandes.length === 0) return demandes;
  const allumee = await gardeAllumee();
  if (!allumee && !demandes.some((d) => d.regimeOffre)) return demandes;
  try {
    const vues = await Promise.allSettled(
      demandes.map((d) => (allumee || d.regimeOffre ? lireGarde(d.id) : Promise.resolve(null))),
    );
    const lues = demandes.map((d, i) => {
      const r = vues[i]!;
      if (r.status === "rejected") return sansCoordonneesClient(d);
      const v = r.value;
      if (!v || v.regime !== REGIME_GARDE) return d;
      const { etat, ...garde } = v;
      // Verdict G4 / avenant [X].18 (b) : nom, e-mail, téléphone et message du client ne sortent qu'APRÈS
      // l'acceptation (« RESERVEE »). Pendant l'offre comme après la caducité, la demande n'en porte aucun.
      if (etat !== "RESERVEE") return { ...sansCoordonneesClient(d), garde };
      return { ...d, garde };
    });
    return avecOrigineDesDoublons(lues);
  } catch {
    return demandes.map(sansCoordonneesClient);
  }
}

/**
 * Doublon (sans promesse client) : retrouve, parmi les demandes du même apporteur, la demande d'origine (même SIREN,
 * vraie offre, reçue avant) pour dire « votre demande du … ». Sans SIREN, rien : le texte reste sans date.
 */
export function avecOrigineDesDoublons(demandes: DemandeEspace[]): DemandeEspace[] {
  return demandes.map((d) => {
    const g = d.garde;
    if (!g || g.promesseClientAt !== null || g.rappelPersonneAt || !g.siren) return d;
    let origine: Date | null = null;
    for (const autre of demandes) {
      const o = autre.garde;
      if (autre.id === d.id || !o || o.siren !== g.siren || o.promesseClientAt === null) continue;
      if (autre.creeAt.getTime() > d.creeAt.getTime()) continue;
      if (!origine || autre.creeAt.getTime() > origine.getTime()) origine = autre.creeAt;
    }
    return origine ? { ...d, garde: { ...g, origineRecueAt: origine } } : d;
  });
}
