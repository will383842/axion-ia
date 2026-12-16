import type { Job } from "bullmq";
import { prisma } from "@/lib/prisma";
import { alertReportsMax } from "@/server/content-gen/shared/content-gen-alerts";
import { prochainMatinParis } from "@/server/content-gen/chaine/branchement/execution-io";
import {
  decisionReport,
  etalementReveilMinutes,
  reportsDejaFaits,
  reportsMax,
} from "@/server/content-gen/queue/reports-et-reservation";
import { reporterAuLendemain } from "./lib-pause-coupe-circuit";
import type { ContentGenJobPayload } from "./content-gen-worker";

/**
 * R3 + R6 — report au lendemain d'un job que le plafond du jour ou du mois retient : le job repasse
 * `queued` (aucun essai consommé), le compteur de reports monte dans sa charge (`reports`, champ
 * optionnel), le réveil est étalé. Au-delà du maximum : le job est arrêté (`cancelled`, brouillon
 * conservé pour une relance à la main) et une alerte part. Lève `DelayedError` quand il reporte.
 */
export async function reporterBorne(
  job: Job<ContentGenJobPayload>,
  p: {
    readonly contentGenJobId: string;
    readonly contentType: string;
    readonly campaignId: string | null;
    readonly motif: string;
    readonly apresArret?: () => Promise<void>;
  },
): Promise<void> {
  const decision = decisionReport(reportsDejaFaits(job.data), reportsMax());
  if (!decision.reporter) {
    await prisma.contentGenJob.update({
      where: { id: p.contentGenJobId },
      data: {
        status: "cancelled",
        errorMessage: `reports_max_atteint: ${p.motif} (${decision.reports} reports)`.slice(
          0,
          1000,
        ),
        completedAt: new Date(),
      },
    });
    await p.apresArret?.().catch(() => undefined);
    void alertReportsMax(p.contentType, p.campaignId, p.motif, decision.reports).catch(
      () => undefined,
    );
    return;
  }
  await prisma.contentGenJob.update({
    where: { id: p.contentGenJobId },
    data: {
      status: "queued",
      completedAt: null,
      errorMessage: `report_${p.motif}: ${decision.reports}/${reportsMax()}`,
    },
  });
  await p.apresArret?.().catch(() => undefined);
  await job.updateData({ ...job.data, reports: decision.reports });
  return reporterAuLendemain(
    job,
    prochainMatinParis(new Date(), etalementReveilMinutes(p.contentGenJobId)),
  );
}
