// Demandes d'avis automatiques (chantier « Avis », lot L8) — constantes PURES partagées par le
// service d'invitations, le balayage et leurs tests. Aucune dépendance serveur.

/** Les quatre interrupteurs (`SiteSetting`, catégorie `general`). ÉTEINTS par défaut : clé absente = éteint. */
export const CLE_DEMANDES_COLLABORATEURS_ACTIF = "avis.demandes.collaborateurs.actif";
export const CLE_DEMANDES_COLLABORATEURS_DEPUIS = "avis.demandes.collaborateurs.depuis";
export const CLE_DEMANDES_CLIENTS_ACTIF = "avis.demandes.clients.actif";
export const CLE_DEMANDES_CLIENTS_DEPUIS = "avis.demandes.clients.depuis";

/** Noms des gabarits de demande (déjà dans `EmailJobName`). */
export const GABARIT_DEMANDE_COLLABORATEUR = "apporteur-demande-avis" as const;
export const GABARIT_DEMANDE_CLIENT = "avis-demande-client" as const;
/** Refus d'avis (modération, lot L11) : émis par `envoi-avis.ts`, hors des deux gabarits de demande. */
export const GABARIT_AVIS_REFUSE = "avis-refuse" as const;
/** Publication d'un avis (M23, transactionnel) : émis par `publication.ts`, derrière `avis.publication.notifier`. */
export const GABARIT_AVIS_PUBLIE = "avis-publie" as const;
/** Les deux gabarits que ce lot émet (`avis-refuse` et `avis-publie` : émetteurs aux lots L6/L11). */
export type GabaritAvis = typeof GABARIT_DEMANDE_COLLABORATEUR | typeof GABARIT_DEMANDE_CLIENT;

/** Client : la demande part 3 jours après le signal de fin de prestation (C10, sans validation). */
export const CLIENT_ENVOI_APRES_JOURS = 3;
/** Client : UNE seule relance, 10 jours après la demande (C10). */
export const CLIENT_RELANCE_APRES_JOURS = 10;
/** Au plus une demande par même adresse sur cette période (C11). */
export const UNE_DEMANDE_PAR_ADRESSE_JOURS = 90;
/** `entite_type` d'une invitation née d'une contresignature d'apporteur. */
export const ENTITE_APPORTEUR_RESEAU = "apporteur_reseau" as const;

/** Nom de la file et de la tâche répétable du balayage (9 h, heure de Paris). */
export const AVIS_QUEUE_NAME = "avis";
export const AVIS_INVITATIONS_JOB_NAME = "avis-invitations";

/** `jobId` déterministes : un seul e-mail par invitation et par étape, même en cas de rejeu. */
export function jobIdDemande(invitationId: string): string {
  return `avis-invit-${invitationId.toLowerCase()}`;
}
export function jobIdRelance(invitationId: string): string {
  return `avis-relance-${invitationId.toLowerCase()}`;
}

export const JOUR_MS = 86_400_000;
export function ajouterJours(d: Date, n: number): Date {
  return new Date(d.getTime() + n * JOUR_MS);
}
