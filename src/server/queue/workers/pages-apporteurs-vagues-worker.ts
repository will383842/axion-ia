/**
 * Worker « pages-apporteurs-vagues » : un passage toutes les 10 minutes (`server/pages-apporteurs/horloge.ts`).
 * L'interrupteur est le réglage `apporteurs_pages.ouverture_auto` (console), lu à chaque passage ; absent = marche,
 * illisible = arrêt. Sans `REVALIDATE_SECRET`, le passage ne fait rien. `concurrency: 1` et un verrou Redis (deux
 * conteneurs pendant une mise en ligne).
 */
import { Worker, type Job } from "bullmq";

import { captureWorkerError } from "@/server/queue/lib/sentry-worker";

export const PAGES_APPORTEURS_VAGUES_QUEUE_NAME = "pages-apporteurs-vagues";

/**
 * Déjà à l'arrêt en base (clic pendant le contrôle) : rien à écrire, l'auteur de l'arrêt est gardé. Sinon l'arrêt
 * passe toujours : si la trace échoue, le réglage est écrit seul et l'échec est signalé.
 */
export async function arreterOuverturePages(): Promise<void> {
  const [{ prisma }, { journaliser }, { CLE_OUVERTURE_AUTO: key, lireModePages }] =
    await Promise.all([
      import("@/lib/prisma"),
      import("@/server/journal/journaliser"),
      import("@/features/pages-apporteurs/vagues/etat"),
    ]);
  const value = { mode: "arret" };
  const reglage = {
    where: { key },
    create: { key, value },
    update: { value, updatedBy: null },
  };
  try {
    await prisma.$transaction(async (tx) => {
      const actuel = await tx.setting.findUnique({ where: { key }, select: { value: true } });
      if (lireModePages(actuel?.value) === "arret") return;
      await journaliser(
        tx,
        {
          action: "apporteurs_pages.ouverture_auto",
          targetType: "setting",
          changes: { avant: "marche", apres: "arret", cause: "page fermée visible" },
          session: null,
        },
        { exiger: true },
      );
      await tx.setting.upsert(reglage);
    });
  } catch (e) {
    console.error("[pages-apporteurs-vagues] arrêt non tracé au journal, réglage écrit seul", e);
    await prisma.setting.upsert(reglage);
  }
}

export async function traiterPassagePagesApporteurs(_job?: Job): Promise<void> {
  const secret = process.env["REVALIDATE_SECRET"];
  if (!secret) {
    console.warn("[pages-apporteurs-vagues] REVALIDATE_SECRET absent : passage sauté");
    return;
  }
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  const [
    { prisma },
    { redis },
    { alerterPagesApporteurs },
    { passerHorloge },
    { mesurerGoogle },
    { PREFIXE_CLES_PAGES },
    { magasinQuotaRedis, reserverInspections },
    { inspecterAvecEtat },
  ] = await Promise.all([
    import("@/lib/prisma"),
    import("@/lib/redis"),
    import("@/server/pages-apporteurs/alerter"),
    import("@/server/pages-apporteurs/horloge"),
    import("@/server/pages-apporteurs/google"),
    import("@/features/pages-apporteurs/vagues/etat"),
    import("@/server/seo-pilotage/inspection/quota"),
    import("@/server/seo-pilotage/inspection/tache"),
  ]);
  const maintenant = () => new Date();
  const issue = await passerHorloge({
    base: process.env["NEXT_PUBLIC_SITE_URL"]?.trim() || "https://axion-ia.com",
    secret,
    fetch,
    maintenant,
    lireReglages: () =>
      prisma.setting.findMany({
        where: { key: { startsWith: PREFIXE_CLES_PAGES } },
        select: { key: true, value: true },
      }),
    ecrire: async (key, valeur) => {
      const value = valeur as object;
      await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
    },
    arreter: arreterOuverturePages,
    creer: async (key, valeur) => {
      await prisma.setting.createMany({
        data: [{ key, value: valeur as object }],
        skipDuplicates: true,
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
    alerter: alerterPagesApporteurs,
    mesurer: (pages, precedente, enregistrer) =>
      mesurerGoogle({
        pages,
        precedente,
        enregistrer,
        reserver: (n) =>
          reserverInspections(
            magasinQuotaRedis(redis as unknown as Parameters<typeof magasinQuotaRedis>[0]),
            "diagnostic",
            n,
            maintenant(),
          ),
        inspecter: inspecterAvecEtat,
        attendre: (ms) => new Promise((ok) => setTimeout(ok, ms)),
        maintenant,
      }),
    journal: (m) => console.warn(`[pages-apporteurs-vagues] ${m}`),
  });
  if (issue !== "sans-controle") console.log(`[pages-apporteurs-vagues] ${issue}`);
}

let workerInstance: Worker | null = null;

export function startPagesApporteursVaguesWorker(): Worker {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env["REDIS_URL"];
  if (!redisUrl) throw new Error("REDIS_URL not set — pages-apporteurs-vagues-worker cannot start");
  workerInstance = new Worker(PAGES_APPORTEURS_VAGUES_QUEUE_NAME, traiterPassagePagesApporteurs, {
    connection: { url: redisUrl },
    concurrency: 1,
  });
  workerInstance.on("failed", (job, err) => {
    console.error(`[pages-apporteurs-vagues-worker] job ${job?.id} failed:`, err.name);
    captureWorkerError("pages-apporteurs-vagues", PAGES_APPORTEURS_VAGUES_QUEUE_NAME, job, err);
  });
  return workerInstance;
}
