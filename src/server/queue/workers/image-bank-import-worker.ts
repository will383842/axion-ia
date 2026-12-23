// Image-bank import worker (Sprint 5 V1).
//
// Consume la queue `image-bank-import` : décodage tmp file, pipeline Sharp
// variants, DB insert. Pour uploads > 5 MB (la version synchrone est
// `imageImportService.importImage()` appelée depuis upload.action.ts).

import fs from "node:fs/promises";

import { Worker, type Job } from "bullmq";

import { getBullConnectionOrThrow } from "../connection";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import { prisma } from "@/lib/prisma";
import { cheminImportTmpAutorise } from "@/server/image-bank/utils/paths";

export type ImageBankImportJobData = {
  batchId?: string;
  tmpFilePath: string;
  originalFilename: string;
  mimetype: string;
  uploadedBy: string;
  initialMetadata?: {
    slug?: string;
    titleFr?: string;
    altFr?: string;
    captionFr?: string;
    keywordsPrimary?: string;
    keywordsSecondary?: string[];
    licenseUrl?: string;
    sourceType?: "photo" | "ai_generated" | "illustration" | "schema";
    aiModel?: string;
    photographerName?: string;
    photographerUrl?: string;
    geoPlacename?: string;
    geoRegion?: string;
    geoPosition?: string;
  };
  triggerEnrich: boolean;
};

export async function traiterImportImageBank(
  job: Job<ImageBankImportJobData, void, string>,
): Promise<void> {
  const { tmpFilePath, originalFilename, mimetype, batchId, triggerEnrich } = job.data;

  // Le chemin vient de la file : on ne lit ni ne supprime rien hors du dossier d'import.
  if (!cheminImportTmpAutorise(tmpFilePath)) {
    throw new Error("tmpFilePath hors du dossier d'import : job refusé");
  }

  try {
    const buffer = await fs.readFile(tmpFilePath);
    console.log(
      `[image-bank-import] read ${buffer.length} bytes (${originalFilename}) job=${job.id}`,
    );

    // Pipeline Sharp + DB insert via service singleton.
    const { imageImportService } =
      await import("@/server/image-bank/services/image-import.service");
    const result = await imageImportService.importImage({
      buffer,
      originalFilename,
      mimetype,
    });

    if (batchId) {
      await prisma.imageImportBatch.update({
        where: { id: batchId },
        data: { successCount: { increment: 1 } },
      });
    }

    await fs.unlink(tmpFilePath).catch(() => undefined);

    // Enqueue enrich job — utilise le client BullMQ Queue directement.
    if (triggerEnrich && result.uuid) {
      const { Queue } = await import("bullmq");
      const enrichQueue = new Queue("image-bank-enrich", {
        connection: getBullConnectionOrThrow(),
      });
      await enrichQueue.add(`enrich-${result.uuid}`, {
        imageId: result.uuid,
        generateEnglish: true,
      });
    }
  } catch (err) {
    if (batchId) {
      await prisma.imageImportBatch
        .update({
          where: { id: batchId },
          data: {
            errorCount: { increment: 1 },
            errors: [
              {
                file: originalFilename,
                message: err instanceof Error ? err.message : String(err),
              },
            ],
          },
        })
        .catch(() => undefined);
    }
    // Dernier essai perdu : plus personne ne relira ce fichier, on le supprime.
    const essais = job.opts?.attempts ?? 1;
    if (job.attemptsMade + 1 >= essais) {
      await fs.unlink(tmpFilePath).catch(() => undefined);
    }
    throw err;
  }
}

export function startImageBankImportWorker(): Worker<ImageBankImportJobData, void, string> {
  const worker = new Worker<ImageBankImportJobData, void, string>(
    "image-bank-import",
    traiterImportImageBank,
    {
      connection: getBullConnectionOrThrow(),
      concurrency: 1,
      lockDuration: 120_000,
      // P2-23 audit indexation 2026-05-18 — bornage retention Redis :
      // garde 1000 jobs completed + 5000 jobs failed max (BullMQ purge auto).
      // Évite saturation Redis long-terme sur high-volume workers.
      removeOnComplete: { count: 1000 },
      removeOnFail: { count: 5000 },
    },
  );

  worker.on("ready", () => console.log("[image-bank-import-worker] ready"));
  worker.on("completed", (job) =>
    console.log(`[image-bank-import-worker] done: ${job.data.originalFilename}`),
  );
  worker.on("failed", (job, err) => {
    console.error(
      `[image-bank-import-worker] failed: ${job?.data?.originalFilename}: ${err.message}`,
    );
    // Le repli passe par `captureWorkerError`, jamais par Sentry en direct :
    // `captureException` est ABSENT du build `@sentry/nextjs` resolu hors
    // bundler Next (mesure prod du 2026-07-21, cf. `lib/sentry-worker.ts`).
    // L'appel direct qui vivait ici levait un TypeError DANS ce gestionnaire,
    // et — place avant l'appel garde — rendait le repli inatteignable.
    captureWorkerError("image-bank-import", "image-bank-import", job, err);
  });

  return worker;
}
