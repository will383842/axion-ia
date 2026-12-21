import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

/**
 * Interrupteur `equipe.mini_fiche_carte` (petite fiche des cartes de personnes), lu par la page. Même lecture que
 * le hub `/fr/equipe` ; éteint ou illisible = les points restent des liens avec leur nom de ville, sans fiche.
 */
export function lireMiniFichesCarte(): Promise<boolean> {
  return interrupteurEquipeActif(CLES_EQUIPE.miniFicheCarte).catch(() => false);
}
