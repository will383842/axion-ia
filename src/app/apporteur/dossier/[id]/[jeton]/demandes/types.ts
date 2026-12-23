// [DEM-1e] Ce que la rubrique « Demandes reçues » lit : des faits, jamais une mesure de la personne.
import type { LigneRappel } from "@/lib/equipe/etat-rappel";

import type { AppelEspace } from "./appel/contrat-appel";
import type { GardeEspace } from "./garde-vue";

export interface DemandeEspace {
  id: string;
  /** Réception de la demande. */
  creeAt: Date;
  /** Vrai seulement pour l'e-mail avec coordonnées (#7). */
  avecCoordonnees: boolean;
  ligne: LigneRappel;
  emailNonRemis: boolean;
  entreprise: string | null;
  contactNom: string | null;
  telephone: string | null;
  email: string | null;
  ville: string | null;
  message: string | null;
  rappelSouhaite: boolean;
  /** Dernier « J'ai essayé, pas de réponse » noté par la personne (événement de journal), sinon absent. */
  essaiAt?: Date | null;
  /** La demande relève du régime de l'offre de priorité (« garde_v3 »). Absent = non. */
  regimeOffre?: boolean;
  /**
   * Régime « garde » (lot L6) : renseigné si la demande relève du régime ET que `equipe.garde_demandes` est allumé ;
   * interrupteur éteint, seulement pour les demandes du régime (une offre déjà posée reste prenable, décision A).
   */
  garde?: GardeEspace | null;
  /**
   * Carte « appel réel » : renseignée pour les seules demandes du régime « appel_v4 ». Absent = ancien affichage, octet pour octet.
   * Ses coordonnées suivent exactement les champs à plat ci-dessus (nom, téléphone, e-mail, message, ville).
   */
  appel?: AppelEspace | undefined;
}

/** Pour l'accueil : un lien et un encart neutre, jamais un nombre. */
export interface AccueilDemandes {
  lien: boolean;
  fenetreOuverte: boolean;
  /** Offres de priorité ouvertes pour cette personne (0 si aucune ou en cas de doute). Aucune coordonnée du client. */
  offresEnCours: number;
  /** Heure limite de la plus proche, déjà mise en forme (heure de Paris) ; `null` sans offre. */
  offreLimite: string | null;
}
