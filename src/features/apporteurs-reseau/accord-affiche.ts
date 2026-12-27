// La demande d'accord d'un règlement, au format de l'affiche (lot 5-E1). Aucune base.
import { accordDuReglement } from "./challenge-regles";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";

/** Lu dans le texte publié, comme le contrôle de la prime. Éteint ou sans demande : champ absent. */
export const accordAffiche = (reglement: string): { acceptationRequise?: boolean } =>
  challengesPaliersActifs() && accordDuReglement(reglement) === "demande"
    ? { acceptationRequise: true }
    : {};
