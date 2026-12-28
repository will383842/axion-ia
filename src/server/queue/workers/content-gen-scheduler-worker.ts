/**
 * Sprint Campaign Controls (§ 25.2 v1.8 2026-05-22) — C.2
 *
 * Scheduler worker — Cron every-5-min (pattern: "* /5 * * * *", no space).
 *
 * Scanne les campagnes `scheduled` dont `startDate <= NOW()` et les
 * passe en `running + startedAt = NOW()`.
 *
 * Ce worker est le pendant côté worker du `scheduleCampaign()` Server Action.
 * L'orchestrateur principal (content-orchestrator-worker) prend ensuite le relais
 * à son prochain tick (15 min max) pour enqueue les ContentGenJob.
 */

import { Worker } from "bullmq";
import { prisma } from "@/lib/prisma";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";

const QUEUE_NAME = "content-gen-scheduler";

async function processJob(): Promise<void> {
  const now = new Date();

  // Scanne les campagnes scheduled dont startDate <= NOW()
  const toActivate = await prisma.coverageCampaign.findMany({
    where: {
      status: "scheduled",
      startDate: { lte: now },
      // Une campagne archivée ne démarre pas : elle dépenserait sans être visible.
      archivedAt: null,
    },
    select: { id: true, name: true },
  });

  if (toActivate.length === 0) {
    return;
  }

  let activated = 0;
  for (const campaign of toActivate) {
    // Écriture conditionnelle : une campagne annulée ou lancée à la main entre la lecture
    // et l'écriture n'est plus « scheduled », donc rien n'est modifié (count 0).
    const { count } = await prisma.coverageCampaign.updateMany({
      where: { id: campaign.id, status: "scheduled", startDate: { lte: now }, archivedAt: null },
      data: { status: "running", startedAt: now },
    });
    if (count === 0) continue;
    activated += count;
    console.log(
      `[content-gen-scheduler] campaign=${campaign.id} (${campaign.name}) scheduled → running at ${now.toISOString()}`,
    );
  }

  if (activated > 0) {
    console.log(`[content-gen-scheduler] activated ${activated} campaign(s)`);
  }
}

let workerInstance: Worker | null = null;

export function startContentGenSchedulerWorker(): Worker {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — content-gen-scheduler-worker cannot start");
  workerInstance = new Worker(QUEUE_NAME, processJob, {
    connection: { url: redisUrl },
    concurrency: 1,
    lockDuration: 120_000,
  });
  workerInstance.on("failed", (job, err) => {
    console.error(`[content-gen-scheduler-worker] job ${job?.id} failed:`, err);
    captureWorkerError("content-gen-scheduler", QUEUE_NAME, job, err);
  });
  return workerInstance;
}

export async function stopContentGenSchedulerWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
}
