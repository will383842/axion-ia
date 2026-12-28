/**
 * Budget jamais bloquant : les articles créés AVANT aujourd'hui et encore en attente d'un budget
 * passent devant la production neuve. Sans cette déduction, les créations d'après minuit
 * consommeraient le budget du jour avant leur réveil (7 h à 9 h) et ils pourraient ne jamais passer.
 * Ne peut que réduire la création. Ne sert JAMAIS à brider le balayage qui remet en file : sinon des
 * reportés dont l'entrée est perdue rempliraient le plafond pour toujours.
 */
import { prisma } from "@/lib/prisma";
import { PREFIXE_REPORT_BUDGET } from "./reports-et-reservation";
import type { ContentType } from "../../../../prisma/generated/client";

/** Borne de lecture : très au-delà de tout volume d'un jour. */
const LECTURE_MAX = 5000;

export interface ReportesBudget {
  readonly total: number;
  readonly parType: Partial<Record<ContentType, number>>;
}

export async function lireReportesBudget(debutJour: Date): Promise<ReportesBudget> {
  const parType: Partial<Record<ContentType, number>> = {};
  try {
    const lignes = await prisma.contentGenJob.findMany({
      where: {
        createdAt: { lt: debutJour },
        errorMessage: { startsWith: PREFIXE_REPORT_BUDGET },
        status: { not: "cancelled" },
        AND: [
          // En attente, ou écrit aujourd'hui : la place reste prise après le réveil.
          { OR: [{ status: "queued" }, { startedAt: { gte: debutJour } }] },
          // Une campagne en pause, annulée ou archivée ne retient la place de personne.
          {
            OR: [
              { campaignId: null },
              {
                campaign: {
                  status: { in: ["running", "scheduled", "completed"] },
                  archivedAt: null,
                },
              },
            ],
          },
        ],
        // Déjà compté parmi les relances du jour : pas deux fois.
        NOT: { retryCount: { gt: 0 }, updatedAt: { gte: debutJour } },
      },
      select: { contentType: true },
      take: LECTURE_MAX,
    });
    for (const { contentType } of lignes) parType[contentType] = (parType[contentType] ?? 0) + 1;
    return { total: lignes.length, parType };
  } catch (err) {
    // Lecture impossible : comportement d'avant, le plafond du jour reste tenu par la réservation.
    console.warn(
      "[orchestrator] reportés pour budget non lus (non bloquant):",
      err instanceof Error ? err.message : err,
    );
    return { total: 0, parType: {} };
  }
}
