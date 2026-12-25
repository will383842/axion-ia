/**
 * Fenêtre de rappel INTERNE (4 heures ouvrées de suivi côté serveur), jamais promise au client dans un texte public ; puis tour d'Axion-IA.com.
 * Module pur. Calendrier des demandes (`jours-ouvres-demandes`) : Pentecôte travaillée, 24/12 et 31/12 fermés dès 12 h. Les deux constantes sont figées par un test : les changer est une décision de Will.
 */
import { ajouterMinutesOuvrees } from "@/lib/heures-ouvrees";
import { calendrierDemandes } from "@/lib/equipe/jours-ouvres-demandes";

export const FENETRE_RAPPEL_MINUTES_OUVREES = 240;
export const ALERTE_NON_RECONTACTE_MINUTES_OUVREES = 120;

/** Fin de la fenêtre : `transmiseAt` + 240 minutes ouvrées. */
export function finFenetreRappel(transmiseAt: Date): Date {
  return ajouterMinutesOuvrees(transmiseAt, FENETRE_RAPPEL_MINUTES_OUVREES, calendrierDemandes);
}

/** Instant où l'alerte « client non recontacté » se lève : début du tour + 120 minutes ouvrées. */
export function limiteRappelAxion(debutTour: Date): Date {
  return ajouterMinutesOuvrees(
    debutTour,
    ALERTE_NON_RECONTACTE_MINUTES_OUVREES,
    calendrierDemandes,
  );
}
