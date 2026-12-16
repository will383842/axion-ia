/**
 * Worker « controle-publication » (V5-1) : ~60 s après une publication, contrôle de la page publique
 * (200, robots, canonique, JSON-LD, présence dans le bon plan), journal + alerte au premier écart.
 *
 * Éteint par défaut (`CONTROLE_PUBLICATION_ENABLED="true"` exact ET pilotage SEO allumé) : sinon le job
 * est consommé sans rien lire. Nouvelle file : un ancien worker ne la connaît pas, les jobs attendent.
 * Des nombres et des chemins publics seulement dans les journaux.
 */
import { Worker, type Job } from "bullmq";

import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import {
  NOM_FILE_CONTROLE_PUBLICATION,
  type ControlePublicationJobData,
} from "@/server/seo-pilotage/controle-publication/types";
import { buildStub, pilotageSeoActif } from "@/server/seo-pilotage/interrupteur";

export async function traiterControlePublication(
  job: Pick<Job<ControlePublicationJobData>, "data">,
): Promise<void> {
  if (!pilotageSeoActif() || buildStub()) return;
  const [{ prisma }, { tacheControlePublication }, { sendTelegram }] = await Promise.all([
    import("@/lib/prisma"),
    import("@/server/seo-pilotage/controle-publication/controle"),
    import("@/lib/telegram"),
  ]);
  const r = await tacheControlePublication(job.data, {
    prisma,
    alerter: (message) => sendTelegram({ tag: "MONITORING", body: message }),
  });
  if (r.issue === "saute") {
    console.log(`[controle-publication] sauté : ${r.motif}`);
    return;
  }
  (r.ok ? console.log : console.warn)(
    `[controle-publication] ${job.data.type} : ${r.ok ? "conforme" : `${r.defauts} défaut(s)`}${r.alerte ? ", alerte envoyée" : ""}`,
  );
}

let workerInstance: Worker<ControlePublicationJobData> | null = null;

export function startControlePublicationWorker(): Worker<ControlePublicationJobData> {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env["REDIS_URL"];
  if (!redisUrl) throw new Error("REDIS_URL not set — controle-publication-worker cannot start");
  workerInstance = new Worker<ControlePublicationJobData>(
    NOM_FILE_CONTROLE_PUBLICATION,
    traiterControlePublication,
    {
      connection: { url: redisUrl },
      concurrency: 1,
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 200 },
    },
  );
  workerInstance.on("failed", (job, err) => {
    console.error(`[controle-publication-worker] job ${job?.id} failed:`, err);
    captureWorkerError("controle-publication", NOM_FILE_CONTROLE_PUBLICATION, job, err);
  });
  return workerInstance;
}

export async function stopControlePublicationWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
}
