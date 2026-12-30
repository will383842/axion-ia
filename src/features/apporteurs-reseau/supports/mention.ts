/**
 * La mention de bas de bloc contact, IDENTIQUE sur toutes les fiches remises aux clients : « Collaborateur
 * Axion-IA.com » / « Collaboratrice Axion-IA.com » (décision de Will, 09/12/2026). JAMAIS « apporteur
 * d'affaires » ni « indépendant » sur une fiche client (charte § 2). L'accord vient de `accordDe` (fiche de
 * la personne) ou du choix de l'onglet, jamais du prénom.
 */
import { PHRASE_STATUT, mentionApporteur } from "../textes-communs/statut";

export { PHRASE_STATUT, mentionApporteur };

/** Qui fait quoi, dit une fois par fiche, après le statut. */
export const PHRASE_MISSION = "Axion-IA.com établit le devis et réalise la mission.";
