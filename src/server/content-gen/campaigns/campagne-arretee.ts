/**
 * Campagne ARRÊTÉE : en pause, annulée, ou archivée (`archivedAt`, sans changement de statut).
 * Ses articles ne sont ni remis en file ni écrits tant qu'elle le reste. Une campagne `completed`
 * n'est PAS arrêtée : ses derniers articles en file restent à écrire.
 */
import type { Prisma } from "../../../../prisma/generated/client";

const STATUTS_ARRETES = ["paused", "cancelled"] as const;

/** Filtre Prisma : les jobs sans campagne, ou d'une campagne qui n'est pas arrêtée. */
export const JOB_HORS_CAMPAGNE_ARRETEE = {
  OR: [
    { campaignId: null },
    { campaign: { is: { status: { notIn: [...STATUTS_ARRETES] }, archivedAt: null } } },
  ],
} satisfies Prisma.ContentGenJobWhereInput;

export function campagneArretee(c: { status: string; archivedAt: Date | null }): boolean {
  return c.archivedAt != null || (STATUTS_ARRETES as ReadonlyArray<string>).includes(c.status);
}

/**
 * `errorMessage` d'un job que le worker a remis en attente parce que sa campagne est arrêtée.
 * Ce n'est pas un échec : à la reprise, le balayage ne le clôt pas pour tentatives épuisées.
 */
export const MOTIF_CAMPAGNE_ARRETEE = "campagne_arretee : en attente de la reprise de la campagne";
