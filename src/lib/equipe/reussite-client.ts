/**
 * [E1b, DEM-1h] Corps de l'écran de réussite d'une demande venue d'une page de collaborateur.
 *
 * Module pur, importé par le formulaire. Sans `rappelJour` (interrupteur éteint), les phrases fixes
 * d'E1b restent à l'identique. Avec `rappelJour`, la phrase de rappel devient celle d'Axion-IA.com
 * seule : jamais l'appel d'une personne précise.
 */
import { phraseRappelEcran } from "@/lib/equipe/jour-rappel";
import { motInforme } from "@/lib/equipe/ecrire-a";
import type { AccordPersonne } from "@/lib/equipe/phrase-message-arrive";

/** Ce que l'écran de confirmation de la sous-page sait (aucune coordonnée du collaborateur). */
export interface IssueEquipe {
  prenom: string;
  informe: boolean;
  avecCoordonnees: boolean;
  rappelSouhaite: boolean;
  /** [DEM-1h] « aujourd'hui », « demain » ou « lundi 14 décembre » ; absent interrupteur éteint. */
  rappelJour?: string;
}

export function corpsReussiteEquipe(
  prenom: string,
  e: IssueEquipe,
  accord: AccordPersonne = "n",
): string {
  const informe = motInforme(accord);
  const rappel = e.rappelJour ? phraseRappelEcran(e.rappelJour) : "Axion-IA.com vous rappelle.";
  if (e.rappelSouhaite && e.avecCoordonnees) {
    return `${rappel} ${prenom} est ${informe} de votre souhait.`;
  }
  if (e.rappelSouhaite) return rappel;
  if (e.informe) {
    return `Axion-IA.com a bien reçu votre message et vous répond. ${prenom} en est ${informe}.`;
  }
  return "Axion-IA.com a bien reçu votre message et vous répond.";
}
