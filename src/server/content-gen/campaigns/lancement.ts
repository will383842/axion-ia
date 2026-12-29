// Cœur du lancement d'une campagne : verrou global, contrôle de budget, bascules de statut.
// Sans "use server" (aucune de ces fonctions n'est une adresse publique) et SANS contrôle de rôle :
// l'appelant l'a fait. L'ordre attendu : avecVerrouLancement → controlerSousVerrou → basculer*.
//
// ⚠️ Ne jamais appeler sous le verrou une fonction qui le reprend : elle attendrait sa propre
// transaction jusqu'au délai de 120 s.

// Pas de `server-only` : la chaîne d'imports d'un test du worker passe par ici.
import { Queue } from "bullmq";
import { prisma } from "@/lib/prisma";
import { lireContexteNouvelle } from "@/features/console-contenus/campagnes/lire-nouvelle";
import { STATUTS_NON_ECRITS } from "@/features/console-contenus/campagnes/lancer-pure";
import { CONTENT_GEN_JOB_OPTIONS } from "@/server/content-gen/queue/job-options";
import { writeContentGenConfig } from "@/server/actions/content-gen/_settings";
import {
  controlerActivation,
  departPrevu,
  refusSansProduction,
  type Controle,
} from "./controle-lancement-pur";
import { lireEtatTitres, poidsBlogFromTitreSeul, refusTitres } from "./titres-campagne";

export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** Verrou consultatif global (`f159-lancement`) : les lancements se suivent un par un. */
export function avecVerrouLancement<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('f159-lancement'))`;
      return fn(tx);
    },
    { timeout: 120_000, maxWait: 15_000 },
  );
}

/** À appeler DANS `avecVerrouLancement` : relit la campagne et le contexte par `tx`. */
export async function controlerSousVerrou(
  tx: Tx,
  id: string,
  maintenant: Date,
  options: {
    readonly reduire?: boolean;
    /** Statut montré à l'écran : s'il a changé, `campaign_changed` AVANT tout calcul de budget. */
    readonly statutAttendu?: string;
    /** Date de départ demandée (programmation) ; sinon celle que la bascule appliquerait. */
    readonly depart?: Date;
  } = {},
): Promise<Controle> {
  const campagne = await tx.coverageCampaign.findUnique({
    where: { id },
    select: {
      status: true,
      dailyArticles: true,
      name: true,
      contentTypeWeights: true,
      archivedAt: true,
      totalTargetCount: true,
      generatedCount: true,
      durationMode: true,
      startDate: true,
      startedAt: true,
      endDate: true,
    },
  });
  if (!campagne) return { ok: false, message: "Cette campagne n'existe plus." };
  if (options.statutAttendu !== undefined && campagne.status !== options.statutAttendu) {
    throw new Error("campaign_changed");
  }
  if (campagne.archivedAt) {
    return { ok: false, message: "Cette campagne est archivée : elle ne peut plus être lancée." };
  }
  // Liste de titres AVANT le budget (lancement, programmation et reprise).
  if (poidsBlogFromTitreSeul(campagne)) {
    const invalides = refusTitres(await lireEtatTitres(id, tx), campagne);
    if (invalides !== null) return { ok: false, message: invalides };
  }
  const nonEcrits = await tx.contentGenJob.count({
    where: { campaignId: id, status: { in: [...STATUTS_NON_ECRITS] } },
  });
  const aControler = { ...campagne, nonEcrits };
  const sansProduction = refusSansProduction(
    aControler,
    maintenant,
    options.depart ?? departPrevu(aControler, maintenant).depart,
  );
  if (sansProduction !== null) return { ok: false, message: sansProduction };
  return controlerActivation(aControler, await lireContexteNouvelle(maintenant, tx), options);
}

let contentGenQueue: Queue | null = null;
function getContentGenQueue(): Queue | null {
  if (contentGenQueue) return contentGenQueue;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return null;
  contentGenQueue = new Queue("content-gen", {
    connection: { url: redisUrl },
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  return contentGenQueue;
}

/**
 * Retire un ancien répétable `recurring-tick` (Redis). À appeler APRÈS la transaction du verrou :
 * une file lente ou en panne ne doit ni garder le verrou global, ni faire expirer la transaction.
 * Plus aucun travail de ce type n'est posé (l'orchestrateur fait avancer les campagnes).
 */
export async function retirerAncienRepetable(
  id: string,
  recurringSchedule: string | null,
): Promise<void> {
  if (!recurringSchedule) return;
  const queue = getContentGenQueue();
  if (!queue) return;
  try {
    await queue.removeRepeatable(
      `campaign-${id}-recurring`,
      { pattern: recurringSchedule, tz: "Europe/Paris" },
      // Le répétable a été posé avec ce jobId : sans lui, rien n'est retiré.
      `campaign-${id}-recurring`,
    );
  } catch (err) {
    console.warn(`[launchCampaign] failed to remove legacy repeatable for campaign ${id}:`, err);
  }
}

/** Historique des pauses (`campaign_pause_history`), à appeler après une reprise. */
export async function noterReprise(
  id: string,
  pausedAt: Date | null,
  auteur: string,
): Promise<void> {
  if (!pausedAt) return;
  // Chemin audité `writeContentGenConfig` : limite de débit + journal (ancienne → nouvelle valeur).
  try {
    const existing = await prisma.contentGenConfig.findUnique({
      where: { key: "campaign_pause_history" },
    });
    const prev = (existing?.value as Array<Record<string, unknown>> | null | undefined) ?? [];
    const next = [
      {
        campaignId: id,
        pausedAt: pausedAt.toISOString(),
        resumedAt: new Date().toISOString(),
      },
      ...prev,
    ].slice(0, 200);
    await writeContentGenConfig("campaign_pause_history", next, auteur, `Resume campagne ${id}`);
  } catch {
    // Un échec de limite de débit ou de journal ne doit pas bloquer la reprise.
  }
}

/** Brouillon ou programmée → en cours (ou programmée si la date de début est future). */
export async function basculerLancement(
  id: string,
  statutAffiche: "draft" | "scheduled",
  options: { readonly rythme?: number } = {},
): Promise<{ statut: "running" | "scheduled"; recurringSchedule: string | null }> {
  const campaign = await prisma.coverageCampaign.findUnique({
    where: { id },
    select: { recurringSchedule: true, status: true, startDate: true },
  });
  // Une campagne programmée ne démarre que si l'écran la montrait programmée : un second clic
  // depuis un écran resté sur « brouillon » ne la démarre pas. Une campagne annulée, terminée
  // ou en cours n'est jamais relancée ici.
  if (!campaign || campaign.status !== statutAffiche) {
    throw new Error("campaign_changed");
  }
  // Brouillon à date de début future : programmée. Déjà programmée : « Démarrer maintenant »
  // la démarre tout de suite. Sans date (ou date passée) : départ immédiat.
  const programmer =
    campaign.status === "draft" &&
    campaign.startDate != null &&
    campaign.startDate.getTime() > Date.now();
  // Écriture gardée sur le statut lu : si la campagne a changé entre-temps, 0 ligne.
  const ecrit = await prisma.coverageCampaign.updateMany({
    where: { id, status: campaign.status, archivedAt: null },
    data: {
      ...(programmer
        ? { status: "scheduled" as const }
        : { status: "running" as const, startedAt: new Date() }),
      ...(options.rythme !== undefined ? { dailyArticles: options.rythme } : {}),
    },
  });
  if (ecrit.count === 0) throw new Error("campaign_changed");

  return {
    statut: programmer ? "scheduled" : "running",
    recurringSchedule: campaign.recurringSchedule ?? null,
  };
}

/** En pause → en cours (ou programmée). Historique et journal restent à l'appelant. */
export async function basculerReprise(
  id: string,
  options: { readonly rythme?: number } = {},
): Promise<
  | { ok: true; statut: "running" | "scheduled"; pausedAt: Date | null }
  | { ok: false; message: string }
> {
  const campaign = await prisma.coverageCampaign.findUnique({
    where: { id },
    select: { pausedAt: true, startDate: true, startedAt: true, status: true },
  });
  if (!campaign) return { ok: false, message: "Cette campagne n'existe plus." };
  // Seule une campagne en pause peut être reprise (pas une campagne annulée ou terminée).
  if (campaign.status !== "paused") {
    return {
      ok: false,
      message:
        "Cette campagne n'est pas en pause : elle ne peut pas être reprise. Rechargez la page.",
    };
  }
  // Date de début encore à venir ET campagne jamais démarrée : la reprise reprogramme.
  // Une campagne déjà démarrée (startedAt) reprend toujours : sa date de début est derrière elle.
  const reprogrammer =
    campaign.startDate != null &&
    campaign.startDate.getTime() > Date.now() &&
    campaign.startedAt == null;
  const statut = reprogrammer ? ("scheduled" as const) : ("running" as const);
  // Gardé sur le statut lu : une campagne annulée ou déjà reprise entre-temps n'est pas relancée.
  const reprise = await prisma.coverageCampaign.updateMany({
    where: { id, status: "paused", archivedAt: null },
    data: {
      status: statut,
      pausedAt: null,
      ...(options.rythme !== undefined ? { dailyArticles: options.rythme } : {}),
    },
  });
  if (reprise.count === 0) {
    return {
      ok: false,
      message:
        "L'état de la campagne a changé entre-temps. Rechargez la page : rien n'a été repris.",
    };
  }
  return { ok: true, statut, pausedAt: campaign.pausedAt ?? null };
}
