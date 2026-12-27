/**
 * Espace client : les rôles et ce qui ferme un accès (ADR 0086, Q11). PUR.
 *
 * Le rôle se relit depuis le membre à CHAQUE requête, jamais depuis la session. Liste fermée en
 * code : une valeur inconnue en base ne donne aucun droit.
 */

export const ROLES_ESPACE_CLIENT = [
  "responsable",
  "facturation",
  "formation_rh",
  "lecteur",
] as const;
export type RoleEspaceClient = (typeof ROLES_ESPACE_CLIENT)[number];

export const LIBELLE_ROLE_ESPACE_CLIENT: Readonly<Record<RoleEspaceClient, string>> = {
  responsable: "Responsable",
  facturation: "Facturation",
  formation_rh: "Formation-RH",
  lecteur: "Lecteur",
};

export interface MembreLu {
  readonly clientId: string;
  readonly role: string;
  readonly retireLe: Date | null;
  readonly contact: {
    readonly clientId: string;
    readonly statut: string;
    readonly partiLe: Date | null;
  };
}

/** Le rôle du membre, ou `null` si l'accès est fermé (retiré, parti, déplacé, rôle inconnu). */
export function roleEffectif(membre: MembreLu): RoleEspaceClient | null {
  if (membre.retireLe !== null) return null;
  if (membre.contact.statut !== "actif" || membre.contact.partiLe !== null) return null;
  if (membre.contact.clientId !== membre.clientId) return null;
  return ROLES_ESPACE_CLIENT.find((r) => r === membre.role) ?? null;
}
