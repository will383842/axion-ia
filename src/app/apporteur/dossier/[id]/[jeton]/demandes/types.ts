// [DEM-1e] Ce que la rubrique « Demandes reçues » lit : des faits, jamais une mesure de la personne.
import type { LigneRappel } from "@/lib/equipe/etat-rappel";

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
  /** Régime « garde » (lot L6) : renseigné seulement si `equipe.garde_demandes` est allumé ET que la demande relève du régime. */
  garde?: GardeEspace | null;
}

/** Pour l'accueil : un lien et un encart neutre, jamais un nombre. */
export interface AccueilDemandes {
  lien: boolean;
  fenetreOuverte: boolean;
}
