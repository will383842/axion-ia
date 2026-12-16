// Demandes d'avis automatiques (lots L9 et L10 du chantier « Avis »). Fichier PUR.
//
// Deux interrupteurs en console, TOUS DEUX ÉTEINTS par défaut :
//   - `avis.demandes.collaborateurs` (demande à la contresignature) ;
//   - `avis.demandes.clients`        (demande après une prestation terminée).
// Chacun est un couple « actif » + « depuis » : la date `depuis` est posée à l'allumage.
// Un événement (contresignature, fin de prestation) antérieur à `depuis` ne déclenche
// JAMAIS de demande : aucune rétroactivité, même en cas de rejeu.

import {
  VALIDITE_INVITATION_CLIENT_JOURS,
  VALIDITE_INVITATION_COLLABORATEUR_JOURS,
} from "./config";
import type { PublicInvitation } from "./jeton-invitation";
import type { OffreAvis } from "./offres";
import { estRoleCollaborateur, type RoleCollaborateur } from "./roles";

export const PUBLICS_DEMANDES = ["collaborateurs", "clients"] as const;
export type PublicDemandes = (typeof PUBLICS_DEMANDES)[number];

/** Clés `SiteSetting` (catégorie `general`). */
export function cleActif(p: PublicDemandes): string {
  return `avis.demandes.${p}.actif`;
}
export function cleDepuis(p: PublicDemandes): string {
  return `avis.demandes.${p}.depuis`;
}

export interface ReglageDemandes {
  readonly actif: boolean;
  /** Posée automatiquement à l'allumage ; `null` tant que l'interrupteur n'a jamais été allumé. */
  readonly depuis: Date | null;
}

/** Réglage par défaut : éteint. */
export const REGLAGE_ETEINT: ReglageDemandes = { actif: false, depuis: null };

export type RaisonRefusDemande =
  | "interrupteur_eteint"
  | "avant_activation"
  | "evenement_sans_date"
  | "adresse_absente"
  | "role_non_branche";

export type DecisionDemande = { ok: true } | { ok: false; raison: RaisonRefusDemande };

/**
 * L'événement (contresignature / fin de prestation) autorise-t-il une demande ?
 * Il faut : interrupteur allumé ET date de l'événement connue ET `date ≥ depuis`.
 */
export function decisionDemande(
  reglage: ReglageDemandes,
  dateEvenement: Date | null,
): DecisionDemande {
  if (!reglage.actif || reglage.depuis === null)
    return { ok: false, raison: "interrupteur_eteint" };
  if (dateEvenement === null || Number.isNaN(dateEvenement.getTime())) {
    return { ok: false, raison: "evenement_sans_date" };
  }
  if (dateEvenement.getTime() < reglage.depuis.getTime()) {
    return { ok: false, raison: "avant_activation" };
  }
  return { ok: true };
}

/** Lecture d'une valeur `SiteSetting` (JSON) en réglage ; toute valeur inattendue = éteint. */
export function reglageDepuisValeurs(actif: unknown, depuis: unknown): ReglageDemandes {
  if (actif !== true) return REGLAGE_ETEINT;
  const d = typeof depuis === "string" ? new Date(depuis) : null;
  if (d === null || Number.isNaN(d.getTime())) return REGLAGE_ETEINT;
  return { actif: true, depuis: d };
}

const JOUR_MS = 86_400_000;

/** `expire_at` initial de la ligne (M09 : client 60 j, collaborateur 90 j). */
export function expireAtInitial(publicCible: PublicInvitation, creeAt: Date): Date {
  const jours =
    publicCible === "client"
      ? VALIDITE_INVITATION_CLIENT_JOURS
      : VALIDITE_INVITATION_COLLABORATEUR_JOURS;
  return new Date(creeAt.getTime() + jours * JOUR_MS);
}

/** Registre des rôles collaborateurs et du gabarit de leur demande (L8 écrit le gabarit). */
export const GABARIT_DEMANDE_PAR_ROLE: Readonly<Record<RoleCollaborateur, string | null>> = {
  apporteur: "apporteur-demande-avis",
  // Déclaré mais NON branché (plan §6, point 16).
  formateur: null,
};

export function gabaritDemandePourRole(role: string): string | null {
  return estRoleCollaborateur(role) ? GABARIT_DEMANDE_PAR_ROLE[role] : null;
}

/** Clé d'idempotence de la file : une demande par invitation et par étape. */
export function jobIdInvitation(invitationId: string, etape: "demande" | "relance"): string {
  return etape === "demande" ? `avis-invit-${invitationId}` : `avis-invit-${invitationId}-relance`;
}

/** Une même adresse ne reçoit pas deux demandes en moins de 90 jours (C11). */
export const FENETRE_ADRESSE_JOURS = 90;
/** Les demandes clients partent 3 jours après la fin de la prestation (C10), via le balayage L8. */
export const DELAI_ENVOI_CLIENT_JOURS = 3;

/** Motifs de révocation qui interdisent toute nouvelle sollicitation de la même adresse. */
export const MOTIFS_JAMAIS_RESOLLICITER = ["remise_temoignage", "client_refuse", "litige"] as const;

export type SignalFinPrestation =
  "session_realisee" | "devis_livre" | "fin_prevue_depassee" | "facture_payee" | "manuel";

/** Prestation du devis → offre notée. `null` = à choisir en console (jamais deviné). */
export function offreDepuisDevis(d: { journeeIa: boolean }): OffreAvis | null {
  return d.journeeIa ? "journee_ia" : null;
}

/** Adresse masquée pour la console : `a***@d***.fr`. Aucune adresse complète affichée. */
export function masquerAdresse(email: string): string {
  const [local = "", domaine = ""] = email.split("@");
  if (!local || !domaine) return "***";
  const point = domaine.lastIndexOf(".");
  const racine = point > 0 ? domaine.slice(0, point) : domaine;
  const ext = point > 0 ? domaine.slice(point) : "";
  return `${local[0]}***@${racine[0] ?? ""}***${ext}`;
}

export type EtatInvitation =
  "retenue" | "envoyee" | "relancee" | "repondue" | "expiree" | "revoquee";

export function etatInvitation(
  i: {
    envoyeeAt: Date | null;
    relanceAt: Date | null;
    utiliseeAt: Date | null;
    revoqueeAt: Date | null;
    expireAt: Date;
  },
  maintenant: Date,
): EtatInvitation {
  if (i.revoqueeAt) return "revoquee";
  if (i.utiliseeAt) return "repondue";
  if (i.expireAt.getTime() <= maintenant.getTime()) return "expiree";
  if (i.relanceAt) return "relancee";
  if (i.envoyeeAt) return "envoyee";
  return "retenue";
}

export const LIBELLE_ETAT: Readonly<Record<EtatInvitation, string>> = {
  retenue: "En attente d'envoi",
  envoyee: "Envoyée",
  relancee: "Relancée",
  repondue: "Répondue",
  expiree: "Expirée",
  revoquee: "Révoquée",
};
