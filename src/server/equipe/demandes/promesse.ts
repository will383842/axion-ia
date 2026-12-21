/**
 * L'information de la personne peut-elle être promise sur la fiche et la page « Écrire à » ?
 * Mêmes conditions serveur que `enregistrerDemandePage` / `decisionInformation` : interrupteurs
 * `equipe.informer_collaborateur` ET `equipe.fenetre_rappel` allumés, personne non en pause, accord de
 * publication v2 ou v3 (`aAccordPublicationPourInformer`), pas d'opposition de la personne aux e-mails.
 * (La condition du SIRET d'une entreprise libre se joue à l'envoi : elle est écrite dans la phrase.)
 * Tout doute (erreur, base absente, membre inconnu) : faux, rien promis.
 */
import { aAccordPublicationPourInformer } from "@/features/apporteurs-reseau/page-equipe-regles";
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, lireInterrupteursEquipe } from "@/server/equipe/interrupteurs";
import { collaborateurOppose } from "./opposition-collaborateur";
import { lireInformation } from "./reglages";

export async function promesseInformation(memberId: string | null | undefined): Promise<boolean> {
  if (!memberId) return false;
  try {
    const e = await lireInterrupteursEquipe([
      CLES_EQUIPE.informerCollaborateur,
      CLES_EQUIPE.fenetreRappel,
    ]);
    if (!e[CLES_EQUIPE.informerCollaborateur].actif || !e[CLES_EQUIPE.fenetreRappel].actif) {
      return false;
    }
    if ((await lireInformation(memberId)).etat !== "active") return false;
    const membre = await prisma.teamMember.findUnique({
      where: { id: memberId },
      select: { apporteurReseauId: true, publicationConsentVersion: true },
    });
    if (!membre || !aAccordPublicationPourInformer(membre)) return false;
    return !(await collaborateurOppose(membre.apporteurReseauId));
  } catch {
    return false;
  }
}
