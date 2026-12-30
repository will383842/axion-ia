/**
 * Ce que les textes disent à une personne du point de départ de ses 6 mois (audit d'argent n° 1) :
 *  · « reservation » : contrat 2.11 et suivants, 6 mois à compter de la RÉSERVATION du rendez-vous ;
 *  · « rendez_vous » : contrats 2.8 à 2.10, 6 mois à compter du rendez-vous tenu ;
 *  · « contrat » : contrat illisible ou plus ancien, aucune règle écrite : « celle de votre contrat ».
 * Aucun calcul ici : seulement le choix d'une phrase.
 */
import { contrat2_11Actif } from "./interrupteur-contrat-2-11";

export type DepartSixMois = "reservation" | "rendez_vous" | "contrat";

export const DUREE_DU_CONTRAT = "la durée écrite dans votre contrat";

/** D'après ce que le dossier sait de son contrat signé (ou de son avenant en vigueur). */
export function departDepuisDossier(d: {
  contratSigne2_11?: boolean;
  contratDepuis2_8?: boolean;
}): DepartSixMois {
  if (d.contratSigne2_11) return "reservation";
  return d.contratDepuis2_8 ? "rendez_vous" : "contrat";
}

/** Sans contrat signé : la règle du contrat qu'on ferait signer aujourd'hui. */
export function departPropose(): DepartSixMois {
  return contrat2_11Actif() ? "reservation" : "rendez_vous";
}

/** Valeur lue dans une charge d'e-mail ; absente ou inconnue : « contrat », qui ne se trompe pour personne. */
export function lireDepart(v: unknown): DepartSixMois {
  return v === "reservation" || v === "rendez_vous" ? v : "contrat";
}
