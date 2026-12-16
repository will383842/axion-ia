// [DEM-1e] Ce que la rubrique « Demandes reçues » lit : des faits, jamais une mesure de la personne.
import type { SuiviEspace } from "@/features/apporteurs-reseau/suivi-demande-page";
import type { LigneRappel } from "@/lib/equipe/etat-rappel";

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
  /** Partie B : affectation et gestes notés ; absent interrupteur éteint ou demande non affectée. */
  suivi?: SuiviEspace | null;
  /** Phrase de refus du dernier « Noter » sur cette demande (code de la liste fermée, traduit par la page). */
  refusSuivi?: string | null;
  /** Saisie rendue après ce refus (geste, choix, note), pour ne rien faire retaper. */
  saisieSuivi?: { geste: string | null; choix: string | null; note: string | null } | null;
}

/** Pour l'accueil : un lien et un encart neutre, jamais un nombre. */
export interface AccueilDemandes {
  lien: boolean;
  fenetreOuverte: boolean;
}
