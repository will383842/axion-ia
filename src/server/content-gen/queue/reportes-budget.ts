/**
 * Budget jamais bloquant : les articles créés AVANT aujourd'hui et encore en attente d'un budget
 * passent devant la production neuve. Sans cette déduction, les créations d'après minuit
 * consommeraient le budget du jour avant leur réveil (7 h à 9 h) et ils pourraient ne jamais passer.
 * Ne peut que réduire la création.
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
        status: "queued",
        createdAt: { lt: debutJour },
        errorMessage: { startsWith: PREFIXE_REPORT_BUDGET },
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
