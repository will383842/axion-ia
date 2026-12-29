/**
 * Budget jamais bloquant : les articles créés AVANT aujourd'hui, encore en attente d'un budget ou
 * commencés aujourd'hui, prennent une place du jour. Ceux en attente passent devant la production
 * neuve : sans cette déduction, les créations d'après minuit consommeraient le budget du jour avant leur réveil (7 h à 9 h) et ils pourraient ne jamais passer.
 * La remise en file de ceux dont l'entrée est perdue ne compte pas leur propre place : sinon ils
 * rempliraient le plafond pour toujours.
 */
import { prisma } from "@/lib/prisma";
import { PREFIXE_REPORT_BUDGET } from "./reports-et-reservation";
import type { ContentType } from "../../../../prisma/generated/client";

/** Borne de lecture : très au-delà de tout volume d'un jour. */
const LECTURE_MAX = 5000;

export interface ReportesBudget {
  readonly total: number;
  readonly parType: Partial<Record<ContentType, number>>;
  /** Part de `total` déjà commencée aujourd'hui. */
  readonly ecrits: number;
  /** Le reste de `total` : leur place est gardée, ils n'ont pas encore commencé. */
  readonly enAttente: ReadonlySet<string>;
}

/** Une campagne en pause, annulée ou archivée ne retient la place de personne. */
const CAMPAGNE_ACTIVE = [
  { campaignId: null },
  {
    campaign: {
      status: { in: ["running" as const, "scheduled" as const, "completed" as const] },
      archivedAt: null,
    },
  },
];

/**
 * Articles déjà comptés aujourd'hui (créés, relancés ou commencés ce jour) puis reportés pour
 * budget : ils se réveillent demain matin et y prendront aussi une place. La reprise d'une campagne
 * les retire de la place de demain.
 */
export async function lireReveilsDuLendemain(debutJour: Date): Promise<string[]> {
  try {
    const lignes = await prisma.contentGenJob.findMany({
      where: {
        status: "queued",
        errorMessage: { startsWith: PREFIXE_REPORT_BUDGET },
        AND: [
          { OR: CAMPAGNE_ACTIVE },
          {
            OR: [
              { createdAt: { gte: debutJour } },
              { startedAt: { gte: debutJour } },
              { retryCount: { gt: 0 }, updatedAt: { gte: debutJour } },
            ],
          },
        ],
      },
      select: { id: true },
      take: LECTURE_MAX,
    });
    return lignes.map((l) => l.id);
  } catch (err) {
    console.warn(
      "[reprise] reportés du jour non lus (non bloquant):",
      err instanceof Error ? err.message : err,
    );
    return [];
  }
}

export async function lireReportesBudget(debutJour: Date): Promise<ReportesBudget> {
  const parType: Partial<Record<ContentType, number>> = {};
  try {
    const lignes = await prisma.contentGenJob.findMany({
      where: {
        createdAt: { lt: debutJour },
        status: { not: "cancelled" },
        OR: [
          // Commencé aujourd'hui : la place est prise, même marqueur effacé par la chaîne
          // d'article ou campagne mise en pause depuis. La correction d'un article pris un jour
          // précédent (journal `kb_retrieve` du worker d'écriture) ne compte pas.
          {
            startedAt: { gte: debutJour },
            OR: [
              { errorMessage: { startsWith: PREFIXE_REPORT_BUDGET } },
              { qualityImprovementAttempts: 0 },
              { logs: { none: { step: "kb_retrieve", timestamp: { lt: debutJour } } } },
            ],
          },
          // En attente : campagnes actives seulement.
          {
            status: "queued",
            errorMessage: { startsWith: PREFIXE_REPORT_BUDGET },
            OR: CAMPAGNE_ACTIVE,
          },
        ],
        // Déjà compté parmi les relances du jour : pas deux fois.
        NOT: { retryCount: { gt: 0 }, updatedAt: { gte: debutJour } },
      },
      select: { id: true, contentType: true, startedAt: true },
      take: LECTURE_MAX,
    });
    const enAttente = new Set<string>();
    for (const { id, contentType, startedAt } of lignes) {
      parType[contentType] = (parType[contentType] ?? 0) + 1;
      if (!startedAt || startedAt < debutJour) enAttente.add(id);
    }
    return { total: lignes.length, parType, ecrits: lignes.length - enAttente.size, enAttente };
  } catch (err) {
    // Lecture impossible : comportement d'avant, le plafond du jour reste tenu par la réservation.
    console.warn(
      "[orchestrator] reportés pour budget non lus (non bloquant):",
      err instanceof Error ? err.message : err,
    );
    return { total: 0, parType: {}, ecrits: 0, enAttente: new Set() };
  }
}
