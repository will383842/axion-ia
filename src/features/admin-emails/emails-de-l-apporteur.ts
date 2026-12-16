/**
 * Les e-mails partis vers UN apporteur — lecture du journal par RATTACHEMENT (lecture seule).
 *
 * Deux clés portent le journal d'un apporteur : son dossier (`ApporteurReseau` / id) et sa fiche
 * collaborateur (`TeamMember` / id), cette dernière avec les alertes internes de la page équipe.
 * Même table que la page « E-mails envoyés » (`email_logs`) : aucune table, aucune migration.
 * La clause est partagée avec le filtre `apporteur` du journal, pour que « Voir tout » montre
 * exactement ce que la fiche résume.
 */

import { prisma } from "@/lib/prisma";
import type { EmailLogStatus } from "../../../prisma/generated/client";

/** Nombre d'e-mails montrés sur la fiche ; au-delà, le lien « Voir tout ». */
export const LIMITE_EMAILS_SECTION_APPORTEUR = 20;

/** Identifiant de la fiche collaborateur de l'apporteur, ou `null` (pas de fiche, ou lecture impossible). */
export async function lireMembreDeLApporteur(apporteurId: string): Promise<string | null> {
  try {
    const m = await prisma.teamMember.findUnique({
      where: { apporteurReseauId: apporteurId },
      select: { id: true },
    });
    return m?.id ?? null;
  } catch {
    return null;
  }
}

/** Clause `where` d'`EmailLog` : les lignes rattachées au dossier de l'apporteur ou à sa fiche équipe. */
export function clauseEmailsApporteur(apporteurId: string, membreId: string | null) {
  return {
    OR: [
      { entityType: "ApporteurReseau", entityId: apporteurId },
      ...(membreId ? [{ entityType: "TeamMember", entityId: membreId }] : []),
    ],
  };
}

export interface EmailDeLaSectionApporteur {
  id: string;
  template: string;
  /** Objet réel (copie conservée), `null` si la copie manque. */
  objet: string | null;
  status: EmailLogStatus;
  bounceType: string | null;
  /** Motif d'échec, de rebond ou d'annulation tel que le journal le garde. */
  motif: string | null;
  /** Date d'envoi si partie, sinon création de la ligne. */
  date: Date;
}

export async function lireEmailsEnvoyesDeLApporteur(
  apporteurId: string,
  limite: number = LIMITE_EMAILS_SECTION_APPORTEUR,
): Promise<{ emails: EmailDeLaSectionApporteur[]; tronque: boolean; panne: boolean }> {
  try {
    const membreId = await lireMembreDeLApporteur(apporteurId);
    const lignes = await prisma.emailLog.findMany({
      where: clauseEmailsApporteur(apporteurId, membreId),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limite + 1,
      select: {
        id: true,
        template: true,
        status: true,
        bounceType: true,
        bounceReason: true,
        error: true,
        createdAt: true,
        sentAt: true,
        contenu: { select: { subject: true } },
      },
    });
    return {
      emails: lignes.slice(0, limite).map((l) => ({
        id: l.id,
        template: l.template,
        objet: l.contenu?.subject ?? null,
        status: l.status,
        bounceType: l.bounceType,
        motif: l.error ?? l.bounceReason ?? null,
        date: l.sentAt ?? l.createdAt,
      })),
      tronque: lignes.length > limite,
      panne: false,
    };
  } catch {
    return { emails: [], tronque: false, panne: true };
  }
}
