/**
 * La promesse des 4 heures peut-elle être faite sur la fiche et la page « Écrire à » ?
 * Vrai seulement si `equipe.informer_collaborateur` ET `equipe.fenetre_rappel` sont allumés et que la
 * personne n'est pas en pause. Tout doute (erreur, base absente, membre inconnu) : faux, rien promis.
 */
import { CLES_EQUIPE, lireInterrupteursEquipe } from "@/server/equipe/interrupteurs";
import { lireInformation } from "./reglages";

export async function promesseQuatreHeures(memberId: string | null | undefined): Promise<boolean> {
  if (!memberId) return false;
  try {
    const e = await lireInterrupteursEquipe([
      CLES_EQUIPE.informerCollaborateur,
      CLES_EQUIPE.fenetreRappel,
    ]);
    if (!e[CLES_EQUIPE.informerCollaborateur].actif || !e[CLES_EQUIPE.fenetreRappel].actif) {
      return false;
    }
    return (await lireInformation(memberId)).etat === "active";
  } catch {
    return false;
  }
}
