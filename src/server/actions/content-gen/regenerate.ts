/**
 * Content Generator — Régénération EN PLACE d'un article existant (2026-06-22).
 *
 * Objectif : faire bénéficier les articles DÉJÀ publiés des nouveaux blocs de la
 * refonte templates (réponses 40-60 mots/H2, avis d'expert interne, point clé,
 * callouts, images de corps, liens profonds…) SANS créer de doublon d'URL.
 *
 * Mécanisme : on relit les paramètres du job d'origine (`Article.generatedByJobId`
 * → ContentGenJob.inputPayload + contentType + anchors + intent + template), on
 * recrée un ContentGenJob identique en y injectant le marqueur `refreshArticleId`,
 * et on l'enqueue. Le `content-publish-worker` détecte ce marqueur et MET À JOUR
 * l'article existant (slug FR PRÉSERVÉ = URL stable, zéro 301) au lieu de créer
 * un nouvel enregistrement.
 *
 * Garde-fous : seuls les articles publiés issus d'un type à générateur direct
 * sont régénérables ; un refresh déjà en vol pour le même article est un no-op ;
 * la publication reste soumise au drip-window + daily-cap du worker (throttle
 * naturel anti-régénération de masse incontrôlée).
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { Queue } from "bullmq";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
// Fix 2026-08-15 (audit e2e) — options par défaut partagées des files content-gen.
import { CONTENT_GEN_JOB_OPTIONS } from "@/server/content-gen/queue/job-options";
import { refreshArticleIdDe } from "@/server/content-gen/lib/refresh";
import {
  articleRegenerable,
  MESSAGE_REFUS_TYPE_NON_REGENERABLE,
} from "@/server/content-gen/lib/article-regenerable";
import {
  campagneArretee,
  campagneFermee,
  JOB_DE_CAMPAGNE_EN_PAUSE,
  MESSAGE_CAMPAGNE_EN_PAUSE,
} from "@/server/content-gen/campaigns/campagne-arretee";
import { requireAdmin } from "./_auth";
import {
  buildRegenerationJobData,
  NON_TERMINAL_STATUSES,
  REGENERABLE_CONTENT_TYPES,
  sujetDeRegeneration,
  type RegenSourceJob,
} from "./regenerate-helpers";

let contentGenQueue: Queue | null = null;
function getContentGenQueue(): Queue | null {
  if (contentGenQueue) return contentGenQueue;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return null;
  // Fix 2026-08-15 (audit e2e) — `defaultJobOptions` partagées : sans elles
  // la file héritait du défaut BullMQ (1 tentative, pas de backoff).
  contentGenQueue = new Queue("content-gen", {
    connection: { url: redisUrl },
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  return contentGenQueue;
}

const MESSAGE_TYPE_NON_REGENERABLE = MESSAGE_REFUS_TYPE_NON_REGENERABLE;

/** Un refresh raté depuis moins de 7 jours écarte l'article du LOT (pas de la régénération unitaire). */
const DELAI_REFRESH_RATE_MS = 7 * 24 * 3600 * 1000;
const STATUTS_REFRESH_RATE = [
  "failed",
  "cancelled",
  "quarantined_critical",
  "quarantined_factcheck",
];

export interface RegenerateArticleResult {
  readonly ok: boolean;
  readonly articleId: string;
  readonly jobId?: string;
  readonly enqueuedInBullmq?: boolean;
  /** Raison de no-op / refus (article introuvable, type non régénérable, refresh déjà en vol…). */
  readonly skippedReason?: string;
  /** Message français lisible à l'écran quand la demande est refusée ou échoue. */
  readonly message?: string;
}

const MESSAGE_ENVOI_REGENERATION_ECHOUE =
  "La régénération n'a pas pu être mise en file (file d'attente injoignable). Rien n'a été généré : réessayez dans quelques minutes.";

/** Cœur interne (sans auth) — utilisé par l'action unitaire ET le batch. */
async function enqueueRegeneration(
  articleId: string,
  createdBy: string,
): Promise<RegenerateArticleResult> {
  const article = await prisma.article.findUnique({
    where: { id: articleId },
    select: {
      id: true,
      status: true,
      generatedByJobId: true,
      translations: { where: { locale: "fr" }, select: { slug: true, title: true } },
    },
  });
  if (!article) {
    return { ok: false, articleId, skippedReason: "article_not_found" };
  }
  if (article.status !== "published") {
    return { ok: false, articleId, skippedReason: `not_published:${article.status}` };
  }

  // F130 — un article écrit à la main (ou d'origine inconnue) n'est JAMAIS réécrit : refus
  // AVANT toute création de job. Plus de job source « dérivé » : sans job d'origine, on refuse.
  const verdict = await articleRegenerable(articleId, undefined, { verifierType: true });
  if (!verdict.ok) {
    return { ok: false, articleId, skippedReason: verdict.motif, message: verdict.message };
  }

  // Job source d'origine → params EXACTS.
  let sourceJob: RegenSourceJob | null = null;
  if (article.generatedByJobId) {
    const found = await prisma.contentGenJob.findUnique({
      where: { id: article.generatedByJobId },
      select: {
        contentType: true,
        targetSearchIntent: true,
        targetLocale: true,
        anchorVilleSlug: true,
        anchorRegionSlug: true,
        anchorDepartementCode: true,
        templateId: true,
        serviceSector: true,
        campaignId: true,
        campaign: { select: { status: true, archivedAt: true } },
        primaryProvider: true,
        fallbackProvider: true,
        targetAudienceSize: true,
        targetAudienceOrganisation: true,
        inputPayload: true,
        outputJsonRaw: true,
      },
    });
    if (found && REGENERABLE_CONTENT_TYPES.has(found.contentType)) {
      // Campagne en pause : refus avant toute écriture, le travail n'attendrait sans le dire.
      if (found.campaign && campagneArretee(found.campaign) && !campagneFermee(found.campaign)) {
        return {
          ok: false,
          articleId,
          skippedReason: "campagne_en_pause",
          message: MESSAGE_CAMPAGNE_EN_PAUSE,
        };
      }
      // Campagne annulée ou archivée : l'article publié reste régénérable, hors de la campagne.
      sourceJob = {
        ...(found as RegenSourceJob),
        ...(campagneFermee(found.campaign) ? { campaignId: null } : {}),
      };
    }
  }
  if (!sourceJob) {
    return {
      ok: false,
      articleId,
      skippedReason: "type_non_regenerable",
      message: MESSAGE_TYPE_NON_REGENERABLE,
    };
  }

  // Sujet : un job de campagne n'a pas de mot-clé dans son payload (le worker le choisit plus tard).
  // On reprend celui qu'il a résolu, sinon le titre français ; à défaut on refuse (jamais de tirage).
  const sujet = sujetDeRegeneration({
    contentType: sourceJob.contentType,
    inputPayload: sourceJob.inputPayload,
    outputJsonRaw: sourceJob.outputJsonRaw,
    titreFr: article.translations[0]?.title ?? null,
  });
  if (!sujet.ok) {
    return { ok: false, articleId, skippedReason: sujet.skippedReason, message: sujet.message };
  }
  if (sujet.primaryKeyword) {
    const base =
      sourceJob.inputPayload &&
      typeof sourceJob.inputPayload === "object" &&
      !Array.isArray(sourceJob.inputPayload)
        ? (sourceJob.inputPayload as Record<string, unknown>)
        : {};
    sourceJob = {
      ...sourceJob,
      inputPayload: { ...base, primaryKeyword: sujet.primaryKeyword },
    };
  }

  // Anti-doublon en vol : un refresh non terminal cible déjà cet article ?
  const inFlight = await prisma.contentGenJob.findFirst({
    where: {
      inputPayload: { path: ["refreshArticleId"], equals: articleId },
      status: { in: [...NON_TERMINAL_STATUSES] as never },
    },
    select: { id: true },
  });
  if (inFlight) {
    return { ok: true, articleId, jobId: inFlight.id, skippedReason: "refresh_in_flight" };
  }

  const { idempotencyKey, inputPayload, data } = buildRegenerationJobData({
    articleId,
    preservedSlug: article.translations[0]?.slug ?? null,
    sourceJob: sourceJob as RegenSourceJob,
    createdBy,
    slotMs: Date.now(),
  });

  // Slot 60s déjà utilisé ? (double-clic) → no-op.
  const existing = await prisma.contentGenJob.findUnique({
    where: { idempotencyKey },
    select: { id: true },
  });
  if (existing) {
    return { ok: true, articleId, jobId: existing.id, enqueuedInBullmq: false };
  }

  const dbJob = await prisma.contentGenJob.create({
    data: data as never,
    select: { id: true },
  });

  // Le job ne reste jamais `queued` sans être posé dans la file : il bloquerait l'article
  // (refresh_in_flight). Aucune ligne supprimée : le job passe `failed`, gardé sur `queued`.
  const marquerEchec = async (motif: string): Promise<void> => {
    await prisma.contentGenJob.updateMany({
      where: { id: dbJob.id, status: "queued" },
      data: { status: "failed", errorMessage: motif, completedAt: new Date() },
    });
  };
  const queue = getContentGenQueue();
  if (!queue) {
    await marquerEchec("redis_indisponible : REDIS_URL absent, régénération non mise en file");
    return {
      ok: false,
      articleId,
      jobId: dbJob.id,
      skippedReason: "file_indisponible",
      message: MESSAGE_ENVOI_REGENERATION_ECHOUE,
    };
  }
  try {
    await queue.add(
      "generate",
      {
        contentGenJobId: dbJob.id,
        contentType: sourceJob.contentType,
        targetSearchIntent: sourceJob.targetSearchIntent,
        inputPayload,
        ...(sourceJob.templateId ? { templateId: sourceJob.templateId } : {}),
      },
      { jobId: `gen-${dbJob.id}` },
    );
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "enqueueRegeneration" } });
    await marquerEchec("envoi_file_echoue : la régénération n'a pas pu être mise en file");
    return {
      ok: false,
      articleId,
      jobId: dbJob.id,
      skippedReason: "envoi_file_echoue",
      message: MESSAGE_ENVOI_REGENERATION_ECHOUE,
    };
  }
  const enqueuedInBullmq = true;

  return { ok: true, articleId, jobId: dbJob.id, enqueuedInBullmq };
}

/**
 * Régénère UN article publié en place (même URL). Server action admin.
 */
export async function regenerateArticle(articleId: string): Promise<RegenerateArticleResult> {
  try {
    const session = await requireAdmin();
    const result = await enqueueRegeneration(articleId, session.userId);
    revalidatePath(`/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/jobs`);
    return result;
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "regenerateArticle" } });
    throw e;
  }
}

export interface RegenerateBatchResult {
  readonly requested: number;
  readonly enqueued: number;
  readonly skipped: number;
  readonly results: readonly RegenerateArticleResult[];
}

/**
 * Régénère par lot les articles tier-1 les plus ANCIENS (par publishedAt asc),
 * issus d'un générateur direct. Cap de sécurité strict (≤ 25) pour éviter une
 * tempête de génération ; la publication reste throttlée par le drip-window +
 * daily-cap du worker. À appeler en plusieurs passes pour couvrir tout le corpus.
 */
export async function regenerateTier1Corpus(opts?: {
  limit?: number;
}): Promise<RegenerateBatchResult> {
  try {
    const session = await requireAdmin();
    const limit = Math.max(1, Math.min(25, opts?.limit ?? 10));

    // Candidats : les plus anciennement rafraîchis d'abord (jamais rafraîchis = en tête), sans ceux
    // qui ont déjà un refresh en cours. Les articles non régénérables sont écartés AVANT la coupe à
    // `limit` : sinon chaque lot retomberait sur les mêmes refus.
    const enCours = await prisma.contentGenJob.findMany({
      where: {
        inputPayload: { path: ["refreshArticleId"], string_starts_with: "" },
        status: { in: [...NON_TERMINAL_STATUSES] as never },
      },
      select: { inputPayload: true },
    });
    const idsEnCours = new Set(
      enCours.map((j) => refreshArticleIdDe(j.inputPayload)).filter((v): v is string => !!v),
    );
    // Refresh fini en échec il y a moins de 7 jours : écarté du lot, sinon il retombe sans fin dessus.
    const rates = await prisma.contentGenJob.findMany({
      where: {
        inputPayload: { path: ["refreshArticleId"], string_starts_with: "" },
        status: { in: STATUTS_REFRESH_RATE as never },
        updatedAt: { gte: new Date(Date.now() - DELAI_REFRESH_RATE_MS) },
      },
      select: { inputPayload: true },
    });
    for (const j of rates) {
      const id = refreshArticleIdDe(j.inputPayload);
      if (id) idsEnCours.add(id);
    }
    const vus = await prisma.article.findMany({
      where: {
        status: "published",
        indexationTier: "tier_1_indexable",
        generatedByJobId: { not: null },
        ...(idsEnCours.size > 0 ? { id: { notIn: [...idsEnCours] } } : {}),
      },
      orderBy: [{ updatedAt: "asc" }, { publishedAt: "asc" }],
      // Fixe : les articles refusés restent en tête du tri ; une coupe liée à `limit` viderait le lot.
      take: 500,
      select: { id: true, generatedByJobId: true },
    });
    // Campagne en pause : l'article serait refusé à l'enfilage et prendrait la place d'un autre.
    // Campagne annulée ou archivée : gardé, la régénération est détachée de la campagne.
    const sourcesEnPause = new Set(
      vus.length === 0
        ? []
        : (
            await prisma.contentGenJob.findMany({
              where: {
                id: { in: vus.map((a) => a.generatedByJobId).filter((v): v is string => !!v) },
                ...JOB_DE_CAMPAGNE_EN_PAUSE,
              },
              select: { id: true },
            })
          ).map((j) => j.id),
    );
    const candidates: Array<{ id: string }> = [];
    for (const a of vus) {
      if (candidates.length >= limit) break;
      if (a.generatedByJobId && sourcesEnPause.has(a.generatedByJobId)) continue;
      if ((await articleRegenerable(a.id, undefined, { verifierType: true })).ok)
        candidates.push(a);
    }

    const results: RegenerateArticleResult[] = [];
    for (const c of candidates) {
      // Séquentiel volontaire : chaque enqueue est léger, et on évite de saturer
      // la queue d'un coup. Le throttle réel est côté worker (drip + cap).
      results.push(await enqueueRegeneration(c.id, session.userId));
    }

    revalidatePath(`/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/jobs`);

    const enqueued = results.filter((r) => r.ok && r.jobId && !r.skippedReason).length;
    return {
      requested: candidates.length,
      enqueued,
      skipped: results.length - enqueued,
      results,
    };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "regenerateTier1Corpus" } });
    throw e;
  }
}
