import type { Job } from "bullmq";
import { prisma } from "@/lib/prisma";
import { rendreFicheSansEchec } from "@/server/content-gen/quality/demande-humaine-io";
import { alertReportsMax } from "@/server/content-gen/shared/content-gen-alerts";
import { prochainMatinParis } from "@/server/content-gen/chaine/branchement/execution-io";
import {
  ALERTE_TOUS_LES,
  decisionReport,
  estMotifBudget,
  etalementReveilMinutes,
  reportsBudgetDejaFaits,
  reportsDejaFaits,
  reportsMax,
} from "@/server/content-gen/queue/reports-et-reservation";
import { MOTIF_PLAFOND_ARTICLES } from "@/server/content-gen/queue/plafond-articles-jour";
import { reporterAuLendemain } from "./lib-pause-coupe-circuit";
import type { ContentGenJobPayload } from "./content-gen-worker";

/**
 * R3 + R6 — report au lendemain d'un job que le plafond du jour ou du mois retient : le job repasse
 * `queued` (aucun essai consommé), le compteur de reports monte dans sa charge (`reports`, champ
 * optionnel), le réveil est étalé. Au-delà du maximum : le job est arrêté (`cancelled`, brouillon
 * conservé pour une relance à la main) et une alerte part. Lève `DelayedError` quand il reporte.
 *
 * Exception : un plafond du jour ou du mois n'arrête JAMAIS le job. Il est reporté autant de fois
 * qu'il le faut, compté à part (`reportsBudget`), avec une alerte tous les 5 reports. Le plafond
 * d'articles du jour non plus, sans compteur ni alerte.
 */
export async function reporterBorne(
  job: Job<ContentGenJobPayload>,
  p: {
    readonly contentGenJobId: string;
    readonly contentType: string;
    readonly campaignId: string | null;
    readonly motif: string;
    /**
     * Jeton d'exécution (`startedAt` lu à la prise du job). Si le job a été annulé ou relancé
     * entre-temps, rien n'est écrit, rien n'est reporté, aucune alerte ne part. Absent : la garde
     * ne porte que sur le statut `cancelled`.
     */
    readonly jeton?: Date | null;
    /** `updatedAt` à garder : rien n'a tourné, le plafond du jour ne doit pas recompter ce job. */
    readonly majLe?: Date;
    readonly apresArret?: () => Promise<void>;
  },
): Promise<void> {
  const budget = estMotifBudget(p.motif);
  // Plafond d'articles du jour : ni compté, ni borné, ni alerté. Ce n'est pas une question d'argent.
  const articles = p.motif === MOTIF_PLAFOND_ARTICLES;
  const decision = articles
    ? { reporter: true, reports: 0 }
    : budget
      ? { reporter: true, reports: reportsBudgetDejaFaits(job.data) + 1 }
      : decisionReport(reportsDejaFaits(job.data), reportsMax());
  // Écritures conditionnelles : un job annulé (ou relancé) n'est jamais remis en `queued`.
  const ou = {
    id: p.contentGenJobId,
    status: { not: "cancelled" as const },
    ...(p.jeton !== undefined ? { startedAt: p.jeton } : {}),
  };
  if (!decision.reporter) {
    const r = await prisma.contentGenJob.updateMany({
      where: ou,
      data: {
        status: "cancelled",
        errorMessage: `reports_max_atteint: ${p.motif} (${decision.reports} reports)`.slice(
          0,
          1000,
        ),
        completedAt: new Date(),
      },
    });
    if (r.count === 0) return;
    // Statut final `cancelled` : un texte à corriger ne reste pas bloqué en `needs_edits`.
    await rendreFicheSansEchec(p.contentGenJobId);
    await p.apresArret?.().catch(() => undefined);
    void alertReportsMax(p.contentType, p.campaignId, p.motif, decision.reports).catch(
      () => undefined,
    );
    return;
  }
  const rq = await prisma.contentGenJob.updateMany({
    where: ou,
    data: {
      status: "queued",
      completedAt: null,
      errorMessage: articles
        ? `report_${p.motif}: en attente d'une place du jour`
        : budget
          ? `report_${p.motif}: ${decision.reports}`
          : `report_${p.motif}: ${decision.reports}/${reportsMax()}`,
      ...(p.majLe ? { updatedAt: p.majLe } : {}),
    },
  });
  if (rq.count === 0) return;
  await p.apresArret?.().catch(() => undefined);
  if (!articles) {
    await job.updateData({
      ...job.data,
      ...(budget ? { reportsBudget: decision.reports } : { reports: decision.reports }),
    });
  }
  if (budget && decision.reports % ALERTE_TOUS_LES === 0) {
    void alertReportsMax(p.contentType, p.campaignId, p.motif, decision.reports, {
      resteEnAttente: true,
    }).catch(() => undefined);
  }
  return reporterAuLendemain(
    job,
    prochainMatinParis(new Date(), etalementReveilMinutes(p.contentGenJobId)),
  );
}
