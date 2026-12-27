/**
 * Dépôt — ports réels de l'approbation (Prisma + BullMQ). Aucune migration. Mêmes écritures que
 * `approveReview` (`src/server/actions/content-gen/review.ts`) : mêmes champs, même file
 * `content-publish`, mêmes options, même charge `{ reviewQueueId, promoteToTier1: true }`.
 */

import { Queue } from "bullmq";
import { prisma } from "@/lib/prisma";
import { CONTENT_GEN_JOB_OPTIONS } from "../queue/job-options";
import { resolveReenqueueAction } from "../queue/reenqueue-policy";
import { ecrireJournalActivite } from "../shared/activity-log-writer";
import {
  CLE_DEROGATION_RESERVES,
  derogationReservesValide,
} from "../fact-check/derogation-reserves";
import { refusFaitDementi } from "../faits-dementis";
import { readContentGenConfigDirect } from "../config-store";
import { seuilMinDepuisReglage } from "../quality/reglages-boucle-defauts";
import { entreeJournalApprobation, type PortsApprobation } from "./approbation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class ReservesChangees extends Error {}

/** Seuil de la boucle qualité ; réglage illisible → défaut partagé (75), comme `lireSeuilBoucle`. */
async function lireSeuil(): Promise<number> {
  const reglage = await readContentGenConfigDirect<unknown>("quality_loop", {}).catch(() => ({}));
  return seuilMinDepuisReglage(reglage);
}

export function creerPortsApprobation(): PortsApprobation {
  return {
    chargerJob: async (cle) => {
      const job = await prisma.contentGenJob.findUnique({
        where: { idempotencyKey: cle },
        select: {
          id: true,
          status: true,
          createdBy: true,
          contentType: true,
          inputPayload: true,
          outputJsonRaw: true,
          qualityScore: true,
          reviewQueue: { select: { id: true, status: true } },
        },
      });
      if (!job) return null;
      const article = await prisma.article.findFirst({
        where: { generatedByJobId: job.id },
        select: { id: true },
      });
      const o = job.outputJsonRaw;
      return {
        id: job.id,
        status: job.status,
        createdBy: job.createdBy,
        contentType: job.contentType,
        inputPayload: job.inputPayload,
        sortie:
          o && typeof o === "object" && !Array.isArray(o) ? (o as Record<string, unknown>) : null,
        articleExiste: article !== null,
        qualityScore: job.qualityScore,
        review: job.reviewQueue,
      };
    },
    trouverValidateur: async (reference) => {
      const u = await prisma.adminUser.findFirst({
        where: UUID.test(reference) ? { id: reference } : { email: reference },
        select: { id: true, email: true, role: true, status: true },
      });
      return u ? { id: u.id, email: u.email, role: u.role, actif: u.status === "active" } : null;
    },
    seuilBoucle: lireSeuil,
    fileDisponible: () => Boolean(process.env.REDIS_URL),
    faitDementi: (reviewId) => refusFaitDementi(prisma, reviewId),
    approuver: async (reviewId, validateurId, options) => {
      // Seuil rejoué dans la requête atomique (note inconnue : pas de refus).
      const seuil = await lireSeuil();
      const approuverFiche = (client: Pick<typeof prisma, "reviewQueue">) =>
        client.reviewQueue.updateMany({
          where: {
            id: reviewId,
            status: "pending",
            job: { OR: [{ qualityScore: null }, { qualityScore: { gte: seuil } }] },
          },
          data: {
            status: "approved",
            reviewedBy: validateurId,
            reviewNotes: options?.notes ?? "[approbation en ligne de commande, dépôt]",
            reviewedAt: new Date(),
          },
        });
      if (!options) return (await approuverFiche(prisma)).count > 0;
      // Malgré les réserves : fiche approuvée ET marqueur posé, ou rien (annulation si la fiche a bougé).
      return prisma
        .$transaction(async (tx) => {
          const r = await approuverFiche(tx);
          if (r.count === 0) return false;
          // Sortie fraîche : une vérification terminée depuis l'analyse change l'empreinte des réserves
          // et annule tout (la transaction est abandonnée), seule la clé du marqueur est ajoutée.
          const frais = await tx.contentGenJob.findUnique({
            where: { id: options.jobId },
            select: { outputJsonRaw: true },
          });
          const brut = frais?.outputJsonRaw;
          const base =
            brut && typeof brut === "object" && !Array.isArray(brut)
              ? (brut as Record<string, unknown>)
              : null;
          const marquee = base ? { ...base, [CLE_DEROGATION_RESERVES]: options.derogation } : null;
          if (!marquee || !derogationReservesValide(marquee, validateurId)) {
            throw new ReservesChangees();
          }
          await tx.contentGenJob.update({
            where: { id: options.jobId },
            data: { outputJsonRaw: marquee as never },
          });
          return true;
        })
        .catch((e: unknown) => {
          if (e instanceof ReservesChangees) return false;
          throw e;
        });
    },
    enfiler: async (reviewId) => {
      const queue = new Queue("content-publish", {
        connection: { url: process.env.REDIS_URL as string },
        defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
      });
      try {
        const bullJobId = `publish-${reviewId}`;
        const existing = await queue.getJob(bullJobId);
        const action = resolveReenqueueAction(existing ? await existing.getState() : null);
        if (action === "skip-in-flight") return "deja_en_vol";
        if (action === "remove-then-enqueue" && existing) await existing.remove();
        await queue.add(
          "publish",
          { reviewQueueId: reviewId, promoteToTier1: true },
          { jobId: bullJobId },
        );
        return "enfile";
      } finally {
        await queue.close();
      }
    },
    journaliser: async (args) => {
      const { acteur, entree } = entreeJournalApprobation(args);
      await ecrireJournalActivite(acteur, entree);
    },
  };
}
