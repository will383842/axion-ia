/**
 * Worker « cas-concrets-vagues » : un passage toutes les 10 minutes (`server/cas-concrets/horloge.ts`).
 * L'interrupteur est le réglage `cas_concrets.ouverture_auto` (console), lu à chaque passage ; absent = arrêt.
 * Sans `REVALIDATE_SECRET`, le passage ne fait rien. `concurrency: 1` et un verrou Redis (deux conteneurs
 * pendant une mise en ligne).
 */
import { Worker, type Job } from "bullmq";

import { captureWorkerError } from "@/server/queue/lib/sentry-worker";

export const CAS_CONCRETS_VAGUES_QUEUE_NAME = "cas-concrets-vagues";

export async function traiterPassageVagues(_job?: Job): Promise<void> {
  const secret = process.env["REVALIDATE_SECRET"];
  if (!secret) {
    console.warn("[cas-concrets-vagues] REVALIDATE_SECRET absent : passage sauté");
    return;
  }
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  const [{ prisma }, { redis }, { sendTelegram }, { passerHorloge }, { VAGUES }, etat] =
    await Promise.all([
      import("@/lib/prisma"),
      import("@/lib/redis"),
      import("@/lib/telegram"),
      import("@/server/cas-concrets/horloge"),
      import("@/lib/cas-concrets/vagues-config"),
      import("@/lib/cas-concrets/ouverture-etat"),
    ]);
  const issue = await passerHorloge({
    base: process.env["NEXT_PUBLIC_SITE_URL"]?.trim() || "https://axion-ia.com",
    secret,
    vagues: VAGUES,
    fetch,
    maintenant: () => new Date(),
    lireReglages: () =>
      prisma.setting.findMany({
        where: { key: { startsWith: etat.PREFIXE_CLES_CAS_CONCRETS } },
        select: { key: true, value: true },
      }),
    ecrireControle: async (controle) => {
      await prisma.setting.upsert({
        where: { key: etat.CLE_CONTROLE },
        create: { key: etat.CLE_CONTROLE, value: controle },
        update: { value: controle },
      });
    },
    memoire: {
      lire: (cle) => redis.get(cle),
      ecrire: async (cle, valeur, duree) => {
        await redis.set(cle, valeur, "EX", duree);
      },
      reserver: async (cle, valeur, duree) =>
        (await redis.set(cle, valeur, "EX", duree, "NX")) !== null,
      liberer: async (cle) => {
        await redis.del(cle);
      },
    },
    alerter: (body) => sendTelegram({ tag: "MONITORING", body }),
    journal: (m) => console.warn(`[cas-concrets-vagues] ${m}`),
  });
  if (issue !== "sans-controle") console.log(`[cas-concrets-vagues] ${issue}`);
}

let workerInstance: Worker | null = null;

export function startCasConcretsVaguesWorker(): Worker {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env["REDIS_URL"];
  if (!redisUrl) throw new Error("REDIS_URL not set — cas-concrets-vagues-worker cannot start");
  workerInstance = new Worker(CAS_CONCRETS_VAGUES_QUEUE_NAME, traiterPassageVagues, {
    connection: { url: redisUrl },
    concurrency: 1,
  });
  workerInstance.on("failed", (job, err) => {
    console.error(`[cas-concrets-vagues-worker] job ${job?.id} failed:`, err.name);
    captureWorkerError("cas-concrets-vagues", CAS_CONCRETS_VAGUES_QUEUE_NAME, job, err);
  });
  return workerInstance;
}
