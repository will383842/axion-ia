/**
 * Content Generator — CRUD CoverageCampaign (admin /coverage, /coverage/new,
 * /coverage/[id]).
 *
 * § 25 master prompt. Création campagne = sélection scope (ville/dépt/région) +
 * volume cible + distribution % + audience mix + intent mix. Le worker
 * `content-orchestrator-worker` (Sprint 4) pick-up `status='running'` et
 * enqueue les jobs ContentGenJob selon distribution.
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { Queue } from "bullmq";
import { revalidatePath } from "next/cache";
import { CronExpressionParser } from "cron-parser";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type {
  CityProcessingMode,
  CoverageScope,
  CoverageStatus,
  ServiceSector,
} from "../../../../prisma/generated/client";
import { logActivity } from "@/server/content-gen/shared/activity-log";
import { remettreEnFileReportes } from "@/server/content-gen/campaigns/reprise-reportes";
import { rendreFichesDesJobsAnnules } from "@/server/content-gen/quality/demande-humaine-io";
import {
  MOTIF_CAMPAGNE_ARRETEE,
  PREFIXE_REPORT,
  SEPARATEUR_MOTIF,
} from "@/server/content-gen/campaigns/campagne-arretee";
import { retirerRegenerationQualite } from "@/server/content-gen/recovery/backlog-recovery";
import { memoriserLancementManuel } from "@/server/content-gen/queue/marque-lancement-manuel";
import { libererIntentionsDeJobsEcartes } from "@/server/content-gen/porte-qualite-contexte-reel-io";
// Fix 2026-08-15 (audit e2e) — options par défaut partagées des files content-gen.
import { CONTENT_GEN_JOB_OPTIONS } from "@/server/content-gen/queue/job-options";
import { BANNED_FROM_EDITORIAL_MIX } from "@/server/content-gen/shared/editorial-mix-rules";
import { coutAfficheUsd } from "@/server/content-gen/shared/cout-affiche";
import { requireAdmin } from "./_auth";
import {
  journalConfirmation,
  jugerConfirmation,
  messageConfirmation,
  type AvertissementDepense,
  type ReponseConfirmation,
} from "@/server/content-gen/campaigns/confirmation-depense";
import { refusEditeur, type ResultatAction } from "./_roles";
import {
  ACTIVE_CAMPAIGN_STATUSES,
  TERMINAL_CAMPAIGN_STATUSES,
  type CampaignListView,
} from "./coverage-status-groups";
import { lireAjout } from "@/server/content-gen/campaigns/ajout";
import {
  avecVerrouLancement,
  basculerLancement,
  basculerReprise,
  controlerSousVerrou,
  noterReprise,
  retirerAncienRepetable,
} from "@/server/content-gen/campaigns/lancement";
import { estCampagneATitres } from "@/server/content-gen/campaigns/titres-campagne";

// Sprint Final P1-3 — Zod runtime validation des inputs Server Actions.
// Schemas structurels — validations métier (somme=100, cron, types interdits)
// restent en code applicatif après parse() pour erreurs stables et messages clairs.
const CoverageCampaignIdSchema = z.string().min(1).max(64);
const CoverageStatusSchema = z.enum([
  "draft",
  "scheduled",
  "running",
  "paused",
  "completed",
  "cancelled",
]);
const ServiceSectorSchema = z.enum([
  "interventions_formations",
  "audits",
  "implementations",
  "un_a_un",
  "sites_web_augmentes",
]);
const CoverageScopeSchema = z.enum(["national", "region", "departement", "ville", "multi"]);
const SlugStringSchema = z.string().min(1).max(120);
const DepartmentCodeSchema = z.string().min(2).max(5);
const PercentRecordSchema = z.record(z.string(), z.number().min(0).max(100));
const CreateCampaignInputSchema = z
  .object({
    name: z.string().min(3).max(200),
    scope: CoverageScopeSchema,
    serviceSector: ServiceSectorSchema.nullable().optional(),
    anchorVilleSlugs: z.array(SlugStringSchema).max(2000).optional(),
    anchorDepartementCodes: z.array(DepartmentCodeSchema).max(110).optional(),
    anchorRegionSlugs: z.array(SlugStringSchema).max(20).optional(),
    totalTargetCount: z.number().int().min(1).max(10_000),
    typeDistribution: PercentRecordSchema,
    audienceMix: PercentRecordSchema,
    searchIntentMix: PercentRecordSchema.optional(),
    estimatedCostUsd: z.number().min(0).max(100_000).optional(),
    estimatedDurationMinutes: z.number().int().min(0).max(1_000_000).optional(),
    cityProcessingMode: z.enum(["parallel", "sequential"]).optional(),
    startDate: z.date().nullable().optional(),
    endDate: z.date().nullable().optional(),
    recurringSchedule: z.string().min(1).max(120).nullable().optional(),
    // P0-1 — primaryKeywords manquait dans createCampaign (audit A-06)
    primaryKeywords: z.array(z.string().min(1).max(200)).max(500).optional(),
  })
  .strict();
const CancelCampaignModeSchema = z.enum(["running_only", "all"]);
const DeltaSchema = z.number().int().min(1).max(1000);
const EstimateCampaignInputSchema = z
  .object({
    totalTargetCount: z.number().int().min(1).max(10_000),
    typeDistribution: PercentRecordSchema,
  })
  .strict();
const FutureDateSchema = z.date();

function adminBase(): string {
  return `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/coverage`;
}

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

export interface CampaignRow {
  readonly id: string;
  readonly name: string;
  readonly status: CoverageStatus;
  readonly scope: CoverageScope;
  readonly serviceSector: ServiceSector | null;
  readonly totalTargetCount: number;
  readonly generatedCount: number;
  readonly publishedCount: number;
  readonly failedCount: number;
  readonly qualityImprovedCount: number;
  readonly estimatedCostUsd: string | null;
  readonly startedAt: Date | null;
  readonly completedAt: Date | null;
  readonly createdAt: Date;
  /** Archivage explicite réversible (null = active dans la liste). */
  readonly archivedAt: Date | null;
  // Sprint Campaign Controls (§ 25.2 v1.8)
  readonly cityProcessingMode: CityProcessingMode;
  readonly currentCityIndex: number | null;
  readonly startDate: Date | null;
  readonly endDate: Date | null;
  readonly recurringSchedule: string | null;
  readonly completedReason: string | null;
  /** Mode de villes (`global_queue` | `custom_subset`) : sert au libellé du périmètre. */
  readonly villeScopeMode: string;
  readonly nbVillesChoisies: number;
  readonly nbVillesAncrees: number;
}

export interface CampaignDetail extends CampaignRow {
  readonly anchorVilleSlugs: ReadonlyArray<string>;
  readonly anchorDepartementCodes: ReadonlyArray<string>;
  readonly anchorRegionSlugs: ReadonlyArray<string>;
  readonly typeDistribution: Record<string, number>;
  readonly audienceMix: Record<string, number>;
  readonly searchIntentMix: Record<string, number> | null;
  readonly estimatedDurationMinutes: number | null;
  // Axes multi-axes (2026-06-21) — exposés pour l'affichage du détail campagne.
  readonly serviceSectorWeights: Record<string, number> | null;
  readonly targetSecteurWeights: Record<string, number> | null;
  readonly villeSurroundingMode: string;
  readonly villeSurroundingRadiusKm: number | null;
  readonly durationMode: string;
}

/** Options de `listCampaigns` (vue archivage + pagination, 2026-07-01). */
export interface ListCampaignsOptions {
  /** Regroupement statut : "active" (défaut) · "archived" · "all". */
  readonly view?: CampaignListView;
  /** Statut EXACT — prime sur `view` s'il est fourni (rétro-compat `?status=`). */
  readonly status?: CoverageStatus;
  readonly serviceSector?: ServiceSector;
  /** Page 1-based (défaut 1). */
  readonly page?: number;
  /** Taille de page (défaut 25, max 200). */
  readonly pageSize?: number;
}

/** Résultat paginé de `listCampaigns`. */
export interface ListCampaignsResult {
  readonly rows: ReadonlyArray<CampaignRow>;
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly view: CampaignListView;
}

const DEFAULT_CAMPAIGN_PAGE_SIZE = 25;
const MAX_CAMPAIGN_PAGE_SIZE = 200;

export async function listCampaigns(opts: ListCampaignsOptions = {}): Promise<ListCampaignsResult> {
  // Fix 2026-08-15 (audit e2e, E5) — "use server" fait de chaque export un
  // endpoint POST public : lecture à garder derrière la même barrière que les
  // mutations.
  await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation (optional enums).
  if (opts.status !== undefined) CoverageStatusSchema.parse(opts.status);
  if (opts.serviceSector !== undefined) ServiceSectorSchema.parse(opts.serviceSector);

  const view: CampaignListView = opts.view ?? "active";
  const pageSize =
    opts.pageSize && opts.pageSize > 0
      ? Math.min(Math.floor(opts.pageSize), MAX_CAMPAIGN_PAGE_SIZE)
      : DEFAULT_CAMPAIGN_PAGE_SIZE;
  const page = opts.page && opts.page > 0 ? Math.floor(opts.page) : 1;

  // Vue de la liste (archivage EXPLICITE via archivedAt + regroupement statut) :
  //  - active      : non archivées, statut non terminal (en cours/pause/brouillon)
  //  - paused      : non archivées, en pause
  //  - terminated  : non archivées, terminées (finie/échouée/annulée)
  //  - archived    : archivées (archivedAt renseigné), quel que soit le statut
  //  - all         : aucun filtre
  const viewFilter =
    view === "archived"
      ? { archivedAt: { not: null } }
      : view === "all"
        ? {}
        : view === "paused"
          ? { archivedAt: null, status: "paused" as CoverageStatus }
          : view === "terminated"
            ? { archivedAt: null, status: { in: [...TERMINAL_CAMPAIGN_STATUSES] } }
            : { archivedAt: null, status: { in: [...ACTIVE_CAMPAIGN_STATUSES] } };

  const where = {
    ...viewFilter,
    // Statut EXACT (dropdown) — affine la vue courante (prime sur le regroupement).
    ...(opts.status ? { status: opts.status } : {}),
    ...(opts.serviceSector ? { serviceSector: opts.serviceSector } : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.coverageCampaign.count({ where }),
    prisma.coverageCampaign.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { rows: rows.map(toRow), total, page, pageSize, view };
}

export async function getCampaign(id: string): Promise<CampaignDetail | null> {
  // Fix 2026-08-15 (audit e2e, E5) — endpoint POST public sans garde sinon.
  await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  CoverageCampaignIdSchema.parse(id);
  const r = await prisma.coverageCampaign.findUnique({ where: { id } });
  if (!r) return null;
  return {
    ...toRow(r),
    anchorVilleSlugs: r.anchorVilleSlugs,
    anchorDepartementCodes: r.anchorDepartementCodes,
    anchorRegionSlugs: r.anchorRegionSlugs,
    typeDistribution: r.typeDistribution as Record<string, number>,
    audienceMix: r.audienceMix as Record<string, number>,
    searchIntentMix: r.searchIntentMix as Record<string, number> | null,
    estimatedDurationMinutes: r.estimatedDurationMinutes,
    serviceSectorWeights: r.serviceSectorWeights as Record<string, number> | null,
    targetSecteurWeights: r.targetSecteurWeights as Record<string, number> | null,
    villeSurroundingMode: r.villeSurroundingMode,
    villeSurroundingRadiusKm: r.villeSurroundingRadiusKm,
    durationMode: r.durationMode,
  };
}

function toRow(r: {
  id: string;
  name: string;
  status: CoverageStatus;
  scope: CoverageScope;
  serviceSector: ServiceSector | null;
  totalTargetCount: number;
  generatedCount: number;
  publishedCount: number;
  failedCount: number;
  qualityImprovedCount: number;
  estimatedCostUsd: unknown;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  archivedAt: Date | null;
  cityProcessingMode: CityProcessingMode;
  currentCityIndex: number | null;
  startDate: Date | null;
  endDate: Date | null;
  recurringSchedule: string | null;
  completedReason: string | null;
  villeScopeMode: string;
  customVilleSlugs: ReadonlyArray<string>;
  anchorVilleSlugs: ReadonlyArray<string>;
}): CampaignRow {
  return {
    id: r.id,
    name: r.name,
    status: r.status,
    scope: r.scope,
    serviceSector: r.serviceSector,
    totalTargetCount: r.totalTargetCount,
    generatedCount: r.generatedCount,
    publishedCount: r.publishedCount,
    failedCount: r.failedCount,
    qualityImprovedCount: r.qualityImprovedCount,
    estimatedCostUsd: r.estimatedCostUsd ? String(r.estimatedCostUsd) : null,
    startedAt: r.startedAt,
    completedAt: r.completedAt,
    createdAt: r.createdAt,
    archivedAt: r.archivedAt,
    cityProcessingMode: r.cityProcessingMode,
    currentCityIndex: r.currentCityIndex,
    startDate: r.startDate,
    endDate: r.endDate,
    recurringSchedule: r.recurringSchedule,
    completedReason: r.completedReason,
    villeScopeMode: r.villeScopeMode,
    nbVillesChoisies: r.customVilleSlugs.length,
    nbVillesAncrees: r.anchorVilleSlugs.length,
  };
}

export interface CreateCampaignInput {
  readonly name: string;
  readonly scope: CoverageScope;
  readonly serviceSector?: ServiceSector | null;
  readonly anchorVilleSlugs?: ReadonlyArray<string>;
  readonly anchorDepartementCodes?: ReadonlyArray<string>;
  readonly anchorRegionSlugs?: ReadonlyArray<string>;
  readonly totalTargetCount: number;
  readonly typeDistribution: Record<string, number>;
  readonly audienceMix: Record<string, number>;
  readonly searchIntentMix?: Record<string, number>;
  readonly estimatedCostUsd?: number;
  readonly estimatedDurationMinutes?: number;
  // Sprint Campaign Controls (§ 25.2 v1.8)
  readonly cityProcessingMode?: "parallel" | "sequential";
  readonly startDate?: Date | null;
  readonly endDate?: Date | null;
  readonly recurringSchedule?: string | null;
  // P0-1 — primaryKeywords (audit A-06) : liste de mots-clés à injecter dans
  // les jobs de la campagne via BullMQ payload. Stockés dans logActivity + BullMQ.
  readonly primaryKeywords?: ReadonlyArray<string>;
}

/**
 * Réordonne les slugs villes en interleaving tier-aware (Tier1→2→3→4→1→...)
 * pour garantir la représentation de toutes les strates de population si
 * la campagne se termine avant couverture complète.
 * Ex: [P,L,M(T1), a,b,c(T2), x,y(T3)] → [P,a,x, L,b,y, M,c]
 */
async function buildTierInterleavedSlugs(slugs: string[]): Promise<string[]> {
  if (slugs.length <= 1) return slugs;
  const cities = await prisma.city.findMany({
    where: { slug: { in: slugs } },
    select: { slug: true, populationTier: true },
  });
  const tierBySlug = new Map(cities.map((c) => [c.slug, c.populationTier ?? 4]));
  const byTier: Record<number, string[]> = { 1: [], 2: [], 3: [], 4: [] };
  for (const slug of slugs) {
    const tier = tierBySlug.get(slug) ?? 4;
    (byTier[tier] ??= []).push(slug);
  }
  const activeTiers = ([1, 2, 3, 4] as const).filter((t) => (byTier[t]?.length ?? 0) > 0);
  if (activeTiers.length <= 1) return slugs;
  const indices: Record<number, number> = Object.fromEntries(activeTiers.map((t) => [t, 0]));
  const result: string[] = [];
  while (result.length < slugs.length) {
    for (const tier of activeTiers) {
      const arr = byTier[tier]!;
      const idx = indices[tier]!;
      if (idx < arr.length) {
        result.push(arr[idx]!);
        indices[tier] = idx + 1;
      }
    }
  }
  return result;
}

export async function createCampaign(input: CreateCampaignInput): Promise<string> {
  try {
    const session = await requireAdmin();
    // Sprint Final P1-3 — Zod runtime validation (structurel) avant checks métier.
    CreateCampaignInputSchema.parse(input);
    if (input.name.length < 3) throw new Error("name_too_short");
    if (input.totalTargetCount < 1 || input.totalTargetCount > 10_000)
      throw new Error("target_count_range");
    // § 25.3 — Si campagne éditoriale (serviceSector défini), les types
    // `landing_ville` et `blog_from_rss` sont interdits dans la distribution.
    // Ils ont leur propre pipeline (coverage villes / RSS worker).
    if (input.serviceSector) {
      for (const key of Object.keys(input.typeDistribution)) {
        if ((BANNED_FROM_EDITORIAL_MIX as ReadonlyArray<string>).includes(key)) {
          throw new Error(
            `editorial_distribution_banned_type:${key} (landing_ville et blog_from_rss ont leur propre pipeline)`,
          );
        }
      }
    }
    const typeSum = Object.values(input.typeDistribution).reduce((a, v) => a + v, 0);
    if (Math.abs(typeSum - 100) > 0.5) throw new Error("type_distribution_must_sum_100");
    const audSum = Object.values(input.audienceMix).reduce((a, v) => a + v, 0);
    if (Math.abs(audSum - 100) > 0.5) throw new Error("audience_mix_must_sum_100");

    // Sprint Campaign Controls — validation des 4 nouveaux champs
    if (input.recurringSchedule) {
      try {
        CronExpressionParser.parse(input.recurringSchedule);
      } catch {
        throw new Error("invalid_cron_expression");
      }
      // Cron valide, mais aucun worker ne traite la récurrence : on refuse plutôt que d'accepter en silence.
      throw new Error(
        "La récurrence des campagnes n'est pas disponible : aucun traitement ne la prend en charge. Créez la campagne sans récurrence ; l'orchestrateur la fait avancer.",
      );
    }
    const now = new Date();
    let effectiveStartDate: Date | null = input.startDate ?? null;
    if (effectiveStartDate && effectiveStartDate < now) {
      // startDate dans le passé → log warning, démarrage immédiat (pas de throw)
      console.warn(
        `[createCampaign] startDate ${effectiveStartDate.toISOString()} is in the past, using null (immediate)`,
      );
      effectiveStartDate = null;
    }
    if (input.endDate && input.endDate <= now) {
      throw new Error("end_date_in_past");
    }
    // Toujours en brouillon : une date ne programme plus rien (le contrôle de budget se fait au
    // lancement ou à la programmation).
    const initialStatus: CoverageStatus = "draft";
    const cityProcessingMode: CityProcessingMode = input.cityProcessingMode ?? "parallel";

    // P2 — Interleaving tier-aware pour équité géographique en mode parallel.
    // En mode sequential, l'ordre est contrôlé volontairement par currentCityIndex.
    const orderedVilleSlugs =
      input.scope === "ville" &&
      cityProcessingMode === "parallel" &&
      (input.anchorVilleSlugs?.length ?? 0) > 1
        ? await buildTierInterleavedSlugs([...(input.anchorVilleSlugs ?? [])])
        : [...(input.anchorVilleSlugs ?? [])];

    const r = await prisma.coverageCampaign.create({
      data: {
        name: input.name,
        status: initialStatus,
        scope: input.scope,
        serviceSector: input.serviceSector ?? null,
        anchorVilleSlugs: orderedVilleSlugs,
        anchorDepartementCodes: input.anchorDepartementCodes
          ? [...input.anchorDepartementCodes]
          : [],
        anchorRegionSlugs: input.anchorRegionSlugs ? [...input.anchorRegionSlugs] : [],
        totalTargetCount: input.totalTargetCount,
        typeDistribution: input.typeDistribution as never,
        audienceMix: input.audienceMix as never,
        ...(input.searchIntentMix ? { searchIntentMix: input.searchIntentMix as never } : {}),
        estimatedCostUsd: input.estimatedCostUsd ?? null,
        estimatedDurationMinutes: input.estimatedDurationMinutes ?? null,
        createdBy: session.userId,
        cityProcessingMode,
        startDate: effectiveStartDate,
        endDate: input.endDate ?? null,
        recurringSchedule: input.recurringSchedule ?? null,
      },
    });
    revalidatePath(adminBase());
    await logActivity({
      session,
      action: "content-gen.campaign.create",
      targetType: "CoverageCampaign",
      targetId: r.id,
      changes: {
        name: input.name,
        scope: input.scope,
        serviceSector: input.serviceSector ?? null,
        targetCount: input.totalTargetCount,
        cityProcessingMode,
        startDate: effectiveStartDate?.toISOString() ?? null,
        endDate: input.endDate?.toISOString() ?? null,
        recurringSchedule: input.recurringSchedule ?? null,
        // P0-1 — primaryKeywords tracés dans audit log (pas de colonne Prisma dédiée)
        primaryKeywords: input.primaryKeywords ?? null,
      },
    });
    return r.id;
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "createCampaign" } });
    throw e;
  }
}

/** Case manquante ou montants changés : le refus à renvoyer, avec les montants ; sinon `null`. */
function refusSansConfirmation(
  avertissement: AvertissementDepense | null,
  reponse: ReponseConfirmation | undefined,
): { message: string; confirmation: AvertissementDepense | null } | null {
  const verdict = jugerConfirmation(avertissement, reponse);
  return verdict === "ok"
    ? null
    : { message: messageConfirmation(verdict), confirmation: avertissement };
}

/** Statut que l'écran montrait au moment du clic : seuls ces deux-là peuvent être lancés. */
export type StatutAfficheLancement = "draft" | "scheduled";

export async function launchCampaign(
  id: string,
  statutAffiche: StatutAfficheLancement,
  confirmation?: ReponseConfirmation,
): Promise<ResultatAction> {
  try {
    const session = await requireAdmin();
    // Sprint Final P1-3 — Zod runtime validation.
    CoverageCampaignIdSchema.parse(id);
    if (statutAffiche !== "draft" && statutAffiche !== "scheduled") {
      throw new Error("campaign_changed");
    }
    let bascule: Awaited<ReturnType<typeof basculerLancement>> | undefined;
    let confirme: AvertissementDepense | null = null;
    try {
      const refus = await avecVerrouLancement(async (tx) => {
        // Le statut AVANT le budget : une campagne changée entre-temps répond « a changé ».
        const controle = await controlerSousVerrou(tx, id, new Date(), {
          statutAttendu: statutAffiche,
        });
        if (!controle.ok) return { message: controle.message };
        const aConfirmer = refusSansConfirmation(controle.avertissement, confirmation);
        if (aConfirmer) return aConfirmer;
        confirme = controle.avertissement;
        bascule = await basculerLancement(id, statutAffiche);
        return null;
      });
      if (refus !== null) return { ok: false, ...refus };
    } catch (e) {
      // La bascule est écrite hors transaction : si elle est faite, on journalise et on le dit.
      if (!bascule) throw e;
      Sentry.captureException(e, { tags: { area: "content-gen", action: "launchCampaign" } });
    }
    await retirerAncienRepetable(id, bascule?.recurringSchedule ?? null);

    revalidatePath(adminBase());
    revalidatePath(`${adminBase()}/${id}`);
    await logActivity({
      session,
      action: "content-gen.campaign.launch",
      targetType: "CoverageCampaign",
      targetId: id,
      changes: {
        recurringSchedule: bascule?.recurringSchedule ?? null,
        statut: bascule?.statut,
        ...journalConfirmation(confirme),
      },
    });
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "launchCampaign" } });
    throw e;
  }
}

export async function pauseCampaign(id: string): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  CoverageCampaignIdSchema.parse(id);
  // Sprint Campaign Controls — récupérer recurringSchedule avant l'update pour cleanup BullMQ repeatable
  const campaignBeforePause = await prisma.coverageCampaign.findUnique({
    where: { id },
    select: { recurringSchedule: true, status: true },
  });
  if (!campaignBeforePause) return { ok: false, message: "Cette campagne n'existe plus." };
  // Seule une campagne en cours peut être mise en pause (pas une campagne annulée ou terminée).
  if (campaignBeforePause.status !== "running") {
    return {
      ok: false,
      message:
        "Cette campagne n'est pas en cours : elle ne peut pas être mise en pause. Rechargez la page.",
    };
  }
  // Gardé sur le statut lu : une campagne changée entre-temps (annulée, terminée, déjà en pause)
  // n'est pas écrasée, et rien n'est purgé de la file.
  const miseEnPause = await prisma.coverageCampaign.updateMany({
    where: { id, status: campaignBeforePause.status },
    data: { status: "paused", pausedAt: new Date() },
  });
  if (miseEnPause.count === 0) {
    return {
      ok: false,
      message:
        "L'état de la campagne a changé entre-temps. Rechargez la page : rien n'a été mis en pause.",
    };
  }

  const { queuedJobs, purgeBullJobs } = await purgerFileCampagne(
    id,
    campaignBeforePause.recurringSchedule,
  );

  revalidatePath(adminBase());
  await logActivity({
    session,
    action: "content-gen.campaign.pause",
    targetType: "CoverageCampaign",
    targetId: id,
    changes: {
      queuedJobs,
      purgeBullJobs,
      removedRecurring: Boolean(campaignBeforePause.recurringSchedule),
    },
  });
  return { ok: true };
}

/**
 * Retire de la file (Redis) ce qu'une campagne arrêtée y a encore : articles en attente et ancien
 * répétable. En base, seul le motif est posé. Commune à la pause et à l'archivage ; non
 * exportée (ce fichier est "use server").
 */
async function purgerFileCampagne(
  id: string,
  recurringSchedule: string | null | undefined,
): Promise<{ queuedJobs: number; purgeBullJobs: number }> {
  // B.2 P0-10 — purge BullMQ jobs en attente pour cette campagne.
  // Même pattern que cancelCampaign : seuls les jobs `queued` en DB ont un
  // BullMQ job correspondant à purger. Les jobs `running` sont laissés
  // terminer (graceful — le worker vérifie campaign.status à chaque tick).
  let purgeBullJobs = 0;
  const queuedJobs = await prisma.contentGenJob.findMany({
    where: { campaignId: id, status: "queued" },
    select: { id: true },
    take: 5000,
  });

  // Motif posé sur les jobs en attente : ils n'ont pas tourné, la reprise ne comptera pas d'essai.
  // Un report en cours (`report_…`) garde son préfixe (même résultat que `avecMotifArret`).
  // SQL paramétré : un `updateMany` changerait `updatedAt`, et le plafond du jour compterait comme
  // consommés des articles relancés un autre jour qui n'ont pas tourné aujourd'hui.
  if (queuedJobs.length > 0) {
    await prisma.$executeRaw`
      UPDATE "content_gen_jobs"
      SET "errorMessage" = CASE
        WHEN NOT COALESCE(starts_with("errorMessage", ${PREFIXE_REPORT}), false)
          THEN ${MOTIF_CAMPAGNE_ARRETEE}
        WHEN strpos("errorMessage", ${MOTIF_CAMPAGNE_ARRETEE}) > 0 THEN "errorMessage"
        ELSE concat("errorMessage", ${SEPARATEUR_MOTIF}::text, ${MOTIF_CAMPAGNE_ARRETEE}::text)
      END
      WHERE "campaignId" = ${id} AND "status" = 'queued'::"ContentGenJobStatus"
    `;
  }

  if (queuedJobs.length > 0) {
    const queue = getContentGenQueue();
    if (queue) {
      for (const job of queuedJobs) {
        try {
          const bullJob = await queue.getJob(`gen-${job.id}`);
          if (bullJob) {
            const state = await bullJob.getState();
            if (
              state === "waiting" ||
              state === "delayed" ||
              state === "waiting-children" ||
              state === "prioritized"
            ) {
              // La reprise recréera la tâche : sa marque « à la main » est notée avant le retrait.
              await memoriserLancementManuel(queue, job.id, bullJob);
              await bullJob.remove();
              purgeBullJobs++;
            }
          }
        } catch {
          // Job actif ou introuvable — ignore, le worker gère via kill_switch.
        }
      }
    }
    console.warn(
      `[purgerFileCampagne] campaign=${id} queued=${queuedJobs.length} bullPurged=${purgeBullJobs}`,
    );
  }

  // Sprint Campaign Controls — retirer le repeatable job si la campagne a un recurringSchedule
  if (recurringSchedule) {
    const queue = getContentGenQueue();
    if (queue) {
      try {
        await queue.removeRepeatable(
          `campaign-${id}-recurring`,
          { pattern: recurringSchedule, tz: "Europe/Paris" },
          // Le répétable a été posé avec ce jobId : sans lui, rien n'est retiré.
          `campaign-${id}-recurring`,
        );
      } catch (err) {
        console.warn(`[purgerFileCampagne] failed to remove repeatable for campaign ${id}:`, err);
      }
    }
  }
  return { queuedJobs: queuedJobs.length, purgeBullJobs };
}

export async function resumeCampaign(
  id: string,
  confirmation?: ReponseConfirmation,
): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  CoverageCampaignIdSchema.parse(id);
  let reprise: Extract<Awaited<ReturnType<typeof basculerReprise>>, { ok: true }> | undefined;
  let rythmeDemande = 1;
  let rythmeReel = 1;
  let confirme: AvertissementDepense | null = null;
  try {
    const refus = await avecVerrouLancement(async (tx) => {
      const avant = await tx.coverageCampaign.findUnique({
        where: { id },
        select: { status: true, dailyArticles: true },
      });
      if (!avant) return { message: "Cette campagne n'existe plus." };
      // Seule une campagne en pause peut être reprise (pas une campagne annulée ou terminée).
      if (avant.status !== "paused") {
        return {
          message:
            "Cette campagne n'est pas en pause : elle ne peut pas être reprise. Rechargez la page.",
        };
      }
      // La reprise ne doit pas être sans issue : le rythme est abaissé à ce qui tient.
      const controle = await controlerSousVerrou(tx, id, new Date(), { reduire: true });
      if (!controle.ok) return { message: controle.message };
      const aConfirmer = refusSansConfirmation(controle.avertissement, confirmation);
      if (aConfirmer) return aConfirmer;
      confirme = controle.avertissement;
      rythmeDemande = avant.dailyArticles >= 1 ? avant.dailyArticles : 1;
      rythmeReel = controle.rythme;
      const r = await basculerReprise(id, rythmeReel < rythmeDemande ? { rythme: rythmeReel } : {});
      if (!r.ok) return { message: r.message };
      reprise = r;
      return null;
    });
    if (refus !== null) return { ok: false, ...refus };
  } catch (e) {
    if (!reprise) throw e;
    Sentry.captureException(e, { tags: { area: "content-gen", action: "resumeCampaign" } });
  }
  // Trace de la pause (audit), au lieu d'un `pausedAt` effacé en silence.
  await noterReprise(id, reprise?.pausedAt ?? null, session.email);
  revalidatePath(adminBase());
  await logActivity({
    session,
    action: "content-gen.campaign.resume",
    targetType: "CoverageCampaign",
    targetId: id,
    changes: {
      statut: reprise?.statut,
      rythmeDemande,
      rythmeReel,
      ...journalConfirmation(confirme),
    },
  });
  // La pause avait retiré de la file les articles reportés pour budget : ils y reviennent. Après la
  // trace et le journal, écrits même si la file tarde.
  if (reprise?.statut === "running") await remettreEnFileReportes(id);
  if (rythmeReel < rythmeDemande) {
    return {
      ok: true,
      message: `Reprise à ${rythmeReel} articles par jour au lieu de ${rythmeDemande}, pour tenir dans le plafond commun.`,
    };
  }
  return { ok: true };
}

/**
 * Mode d'annulation campagne (§ 12.1 master prompt).
 *
 * - `running_only` : seuls les jobs encore `queued` ou `running` sont cancelled.
 *   Les jobs `needs_review`, `approved`, `publishing`, `published` restent.
 * - `all` : tous les jobs non-published de la campagne sont cancelled. La
 *   campagne ne pourra plus rien produire.
 */
export type CancelCampaignMode = "running_only" | "all";

export interface CancelCampaignResult {
  readonly campaignId: string;
  readonly mode: CancelCampaignMode;
  /** Nombre de jobs RÉELLEMENT annulés (ceux qui avaient changé entre-temps ne comptent pas). */
  readonly cancelledJobs: number;
  readonly removedBullJobs: number;
  /** Refus (campagne introuvable, déjà terminée ou archivée, changée entre-temps) : `false` + message. */
  readonly ok?: false;
  readonly message?: string;
}

export async function cancelCampaign(
  id: string,
  mode: CancelCampaignMode = "running_only",
): Promise<CancelCampaignResult> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  CoverageCampaignIdSchema.parse(id);
  CancelCampaignModeSchema.parse(mode);

  const refus = (message: string): CancelCampaignResult => ({
    campaignId: id,
    mode,
    cancelledJobs: 0,
    removedBullJobs: 0,
    ok: false,
    message,
  });

  // 1. Flippe la campagne en cancelled + completedAt (terminal) — seulement si elle est encore
  // dans le statut lu : une campagne déjà terminée (terminée, échouée, annulée) ou archivée n'est
  // pas repassée en `cancelled`, et une campagne changée entre-temps n'est pas écrasée.
  const avant = await prisma.coverageCampaign.findUnique({
    where: { id },
    select: { status: true, archivedAt: true },
  });
  if (!avant) return refus("Cette campagne n'existe plus.");
  if (avant.archivedAt !== null || TERMINAL_CAMPAIGN_STATUSES.includes(avant.status)) {
    return refus(
      "Cette campagne est déjà terminée ou archivée : elle ne peut plus être annulée. Rechargez la page.",
    );
  }
  const arretee = await prisma.coverageCampaign.updateMany({
    where: { id, status: avant.status },
    data: { status: "cancelled", completedAt: new Date() },
  });
  if (arretee.count === 0) {
    return refus(
      "L'état de la campagne a changé entre-temps. Rechargez la page : rien n'a été annulé.",
    );
  }

  // 2. Identifie les jobs à cancel selon le mode. `running_only` reste safe par
  // défaut (préserve les contenus déjà générés en attente de review). `all`
  // est destructif (cancelle aussi les needs_review/approved non publiés).
  const statusesToCancel =
    mode === "all"
      ? ["queued", "running", "needs_review", "approved", "publishing", "quality_improving"]
      : ["queued", "running", "quality_improving"];

  const jobsToCancel = await prisma.contentGenJob.findMany({
    where: {
      campaignId: id,
      status: { in: statusesToCancel as never },
    },
    select: { id: true },
    take: 5000, // cap raisonnable
  });

  // Écriture gardée : seuls les jobs encore dans un statut annulable sont écrasés (un article
  // publié entre la lecture et ici reste publié) ; le compteur rendu est le nombre réellement annulé.
  let cancelledJobs = 0;
  if (jobsToCancel.length > 0) {
    const { count } = await prisma.contentGenJob.updateMany({
      where: {
        id: { in: jobsToCancel.map((j) => j.id) },
        status: { in: statusesToCancel as never },
      },
      data: {
        status: "cancelled",
        errorMessage: `Campagne ${id} annulée (mode=${mode})`,
        completedAt: new Date(),
      },
    });
    cancelledJobs = count;
    // Les fiches `needs_edits` de ces jobs reviennent à la relecture (approved/rejected inchangées).
    if (count > 0) {
      await rendreFichesDesJobsAnnules(jobsToCancel.map((j) => j.id));
      // Les sujets réservés par les jobs réellement annulés (pas ceux publiés entre-temps).
      // La campagne est déjà annulée : une panne ici ne doit empêcher ni la purge ni le journal.
      try {
        const annules = await prisma.contentGenJob.findMany({
          where: { id: { in: jobsToCancel.map((j) => j.id) }, status: "cancelled" },
          select: { id: true },
        });
        await libererIntentionsDeJobsEcartes(annules.map((j) => j.id));
      } catch (e) {
        console.warn(
          JSON.stringify({
            event: "content_gen.liberation_apres_annulation_campagne_echouee",
            campagne: id,
            erreur: e instanceof Error ? e.message.slice(0, 160) : "inconnue",
          }),
        );
      }
    }
  }

  // 3. Purge les BullMQ jobs waiting/delayed correspondants (best-effort).
  // Les jobs `active` sont laissés terminer leur cycle (graceful shutdown du
  // worker). Le worker re-vérifie kill_switch / campaign.status à chaque tick.
  let removedBullJobs = 0;
  const queue = getContentGenQueue();
  if (queue && jobsToCancel.length > 0) {
    for (const job of jobsToCancel) {
      try {
        const bullJob = await queue.getJob(`gen-${job.id}`);
        if (bullJob) {
          const state = await bullJob.getState();
          if (
            state === "waiting" ||
            state === "delayed" ||
            state === "waiting-children" ||
            state === "prioritized"
          ) {
            await bullJob.remove();
            removedBullJobs++;
          }
        }
      } catch {
        // Job actif ou déjà terminé — laisse le worker gérer.
      }
    }
  }

  revalidatePath(adminBase());
  revalidatePath(`${adminBase()}/${id}`);
  await logActivity({
    session,
    action: "content-gen.campaign.cancel",
    targetType: "CoverageCampaign",
    targetId: id,
    changes: {
      mode,
      cancelledJobs,
      removedBullJobs,
    },
  });
  return {
    campaignId: id,
    mode,
    cancelledJobs,
    removedBullJobs,
  };
}

/**
 * Ajoute des articles à une campagne en cours ou en pause (l'orchestrateur les prend au passage
 * suivant). L'ajout augmente la dépense : il se confirme toujours, sur les montants montrés, comparés
 * sous le verrou du lancement.
 */
export async function incrementCampaignTarget(
  id: string,
  delta: number,
  confirmation?: ReponseConfirmation,
): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  CoverageCampaignIdSchema.parse(id);
  DeltaSchema.parse(delta);
  // Une campagne à titres ne reçoit pas d'ajout : son total suit sa liste.
  const campaign = await prisma.coverageCampaign.findUnique({
    where: { id },
    select: { contentTypeWeights: true },
  });
  if (
    campaign &&
    (await estCampagneATitres({ id, contentTypeWeights: campaign.contentTypeWeights }))
  ) {
    throw new Error("campaign_titres_fixes");
  }
  let confirme: AvertissementDepense | null = null;
  try {
    const refus = await avecVerrouLancement(async (tx) => {
      const plan = await lireAjout(tx, id, delta, new Date());
      if (!plan.ok) return { message: plan.message };
      const verdict = jugerConfirmation(plan.avertissement, confirmation);
      if (verdict !== "ok") {
        return {
          message:
            verdict === "manquante"
              ? "Lisez les montants, cochez « Je confirme cette dépense », puis recommencez. Rien n'a été ajouté."
              : `${messageConfirmation(verdict)} Rien n'a été ajouté.`,
          confirmation: plan.avertissement,
        };
      }
      confirme = plan.avertissement;
      const r = await tx.coverageCampaign.updateMany({
        where: {
          id,
          status: { in: ["running", "paused"] },
          archivedAt: null,
          totalTargetCount: plan.totalAvant,
        },
        data: {
          totalTargetCount: { increment: delta },
          // Le coût estimé suit le volume (sans estimation, la colonne reste vide : NULL + x = NULL).
          estimatedCostUsd: { increment: coutAfficheUsd(delta) },
          ...(plan.villeParVille ? { currentCityIndex: 0 } : {}),
        },
      });
      if (r.count === 0) {
        return {
          message:
            "L'état de la campagne a changé entre-temps. Rechargez la page : rien n'a été ajouté.",
        };
      }
      return null;
    });
    if (refus !== null) {
      // La fiche se relit : les montants montrés redeviennent ceux du moment.
      revalidatePath(`${adminBase()}/${id}`);
      return { ok: false, ...refus };
    }
  } catch (e) {
    // L'écriture est dans la transaction : si elle échoue, rien n'est ajouté.
    Sentry.captureException(e, {
      tags: { area: "content-gen", action: "incrementCampaignTarget" },
    });
    throw e;
  }
  revalidatePath(`${adminBase()}/${id}`);
  await logActivity({
    session,
    action: "content-gen.campaign.add-slots",
    targetType: "CoverageCampaign",
    targetId: id,
    changes: { delta, ...journalConfirmation(confirme) },
  });
  return { ok: true };
}

/**
 * Estimation coût/durée AVANT lancement (bouton "Dry run" § 15.2 + § 25.3).
 *
 * Calcul léger côté serveur (pas d'appel LLM) :
 * - coût/contenu estimé par type via prix moyens (1500 mots ~ $0.05 OpenAI 4o
 *   + $0.01 Anthropic + $0.005 Perplexity = $0.065/contenu défaut)
 * - durée estimée : SLO p50 § 4 master prompt (landing ville 90s, blog 40s)
 */
export interface EstimateCampaignInput {
  readonly totalTargetCount: number;
  readonly typeDistribution: Record<string, number>;
}

export interface EstimateCampaignResult {
  readonly totalTargetCount: number;
  readonly estimatedCostUsd: number;
  readonly estimatedDurationMinutes: number;
  readonly breakdown: ReadonlyArray<{
    readonly contentType: string;
    readonly count: number;
    readonly unitCostUsd: number;
    readonly unitDurationSec: number;
  }>;
}

const UNIT_COSTS_USD: Record<string, number> = {
  landing_ville: 0.08,
  blog_article: 0.07,
  blog_from_title: 0.07,
  blog_from_keywords: 0.07,
  blog_from_rss: 0.04,
  comparison: 0.09,
  guide_pilier: 0.18,
  faq_standalone: 0.04,
  qa_derived: 0.01,
};

const UNIT_DURATION_SEC: Record<string, number> = {
  landing_ville: 90,
  blog_article: 60,
  blog_from_title: 60,
  blog_from_keywords: 60,
  blog_from_rss: 40,
  comparison: 70,
  guide_pilier: 150,
  faq_standalone: 30,
  qa_derived: 10,
};

export async function estimateCampaign(
  input: EstimateCampaignInput,
): Promise<EstimateCampaignResult> {
  await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  EstimateCampaignInputSchema.parse(input);
  if (input.totalTargetCount < 1 || input.totalTargetCount > 10_000) {
    throw new Error("target_count_range");
  }
  const sum = Object.values(input.typeDistribution).reduce((a, v) => a + v, 0);
  if (Math.abs(sum - 100) > 0.5) throw new Error("type_distribution_must_sum_100");

  const breakdown = Object.entries(input.typeDistribution).map(([type, pct]) => {
    const count = Math.round((input.totalTargetCount * pct) / 100);
    const unitCostUsd = UNIT_COSTS_USD[type] ?? 0.06;
    const unitDurationSec = UNIT_DURATION_SEC[type] ?? 60;
    return { contentType: type, count, unitCostUsd, unitDurationSec };
  });

  const estimatedCostUsd = breakdown.reduce((a, b) => a + b.count * b.unitCostUsd, 0);
  // Durée séquentielle / concurrency (default 5 selon § 13.1). Si Will a
  // configuré concurrency=N, on divise par N.
  const totalSec = breakdown.reduce((a, b) => a + b.count * b.unitDurationSec, 0);
  const concurrency = 5;
  const estimatedDurationMinutes = Math.ceil(totalSec / concurrency / 60);

  return {
    totalTargetCount: input.totalTargetCount,
    estimatedCostUsd: Math.round(estimatedCostUsd * 100) / 100,
    estimatedDurationMinutes,
    breakdown,
  };
}

// ============================================================
// Sprint Campaign Controls (§ 25.2 v1.8 2026-05-22)
// ============================================================

/**
 * Passe une campagne draft → scheduled avec une date de démarrage future.
 * Le scheduler worker (content-gen-scheduler-worker) scanne toutes les 5 min
 * les campagnes scheduled dont startDate <= NOW() et les passe running.
 */
export async function scheduleCampaign(
  id: string,
  startDate: Date,
  confirmation?: ReponseConfirmation,
): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  CoverageCampaignIdSchema.parse(id);
  FutureDateSchema.parse(startDate);
  const now = new Date();
  if (startDate <= now) throw new Error("start_date_must_be_future");
  let ecrite = false;
  let confirme: AvertissementDepense | null = null;
  try {
    const refus = await avecVerrouLancement(async (tx) => {
      const avant = await tx.coverageCampaign.findUnique({
        where: { id },
        select: { status: true },
      });
      if (!avant) return { message: "Cette campagne n'existe plus." };
      if (avant.status !== "draft" && avant.status !== "scheduled") {
        return {
          message:
            "Seul un brouillon ou une campagne programmée peut recevoir une date de démarrage.",
        };
      }
      const controle = await controlerSousVerrou(tx, id, now, { depart: startDate });
      if (!controle.ok) return { message: controle.message };
      const aConfirmer = refusSansConfirmation(controle.avertissement, confirmation);
      if (aConfirmer) return aConfirmer;
      confirme = controle.avertissement;
      const r = await prisma.coverageCampaign.updateMany({
        where: { id, status: avant.status, archivedAt: null },
        data: { status: "scheduled", startDate },
      });
      if (r.count === 0) {
        return {
          message:
            "L'état de la campagne a changé entre-temps. Rechargez la page : rien n'a été programmé.",
        };
      }
      ecrite = true;
      return null;
    });
    if (refus !== null) return { ok: false, ...refus };
  } catch (e) {
    if (!ecrite) throw e;
    Sentry.captureException(e, { tags: { area: "content-gen", action: "scheduleCampaign" } });
  }
  revalidatePath(adminBase());
  revalidatePath(`${adminBase()}/${id}`);
  await logActivity({
    session,
    action: "content-gen.campaign.schedule",
    targetType: "CoverageCampaign",
    targetId: id,
    changes: { startDate: startDate.toISOString(), ...journalConfirmation(confirme) },
  });
  return { ok: true };
}

/**
 * Étend la date de fin d'une campagne active.
 * Audit SOC2 obligatoire : action CAMPAIGN_DEADLINE_EXTENDED loggée.
 */
// Sprint A-suite P6 — Item 6. CampaignTemplate preset selector wizard.

export interface CampaignTemplateRow {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  readonly config: unknown;
}

/**
 * Retourne les CampaignTemplate actifs triés par slug.
 * Utilisé par le wizard Coverage (step 0 Preset) pour afficher les presets.
 */
export async function listCampaignTemplates(): Promise<ReadonlyArray<CampaignTemplateRow>> {
  // Fix 2026-08-15 (audit e2e, E5) — endpoint POST public sans garde sinon.
  // Placé HORS du try : un appel non authentifié doit échouer, pas retourner [].
  await requireAdmin();
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await (prisma as any).campaignTemplate.findMany({
      where: { isActive: true },
      orderBy: { slug: "asc" },
      select: { id: true, slug: true, name: true, description: true, config: true },
    });
    return (rows as CampaignTemplateRow[]) ?? [];
  } catch {
    // DB non disponible (stub build-time) ou table non encore créée → tableau vide.
    return [];
  }
}

export async function extendCampaignDeadline(id: string, newEndDate: Date): Promise<void> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  CoverageCampaignIdSchema.parse(id);
  FutureDateSchema.parse(newEndDate);
  const now = new Date();
  if (newEndDate <= now) throw new Error("end_date_in_past");
  await prisma.coverageCampaign.update({
    where: { id },
    data: { endDate: newEndDate },
  });
  revalidatePath(adminBase());
  revalidatePath(`${adminBase()}/${id}`);
  await logActivity({
    session,
    action: "content-gen.campaign.extend-deadline",
    targetType: "CoverageCampaign",
    targetId: id,
    changes: { newEndDate: newEndDate.toISOString(), soc2: "CAMPAIGN_DEADLINE_EXTENDED" },
  });
}

// ─── Archivage explicite réversible + suppression définitive (2026-07-03) ───
// L'archivage (archivedAt) masque une campagne de la vue par défaut SANS toucher
// son statut : réversible via unarchiveCampaign. La suppression, elle, est
// définitive (une campagne supprimée ne peut plus être réactivée).

/**
 * Abandonne les articles encore en file d'une campagne qui n'écrira plus : sans cela ils
 * dépenseraient plus tard pour elle. À l'archivage, seulement si elle est terminée (une campagne
 * finie par sa date garde les articles en attente de budget) ; à la suppression, quel que soit son
 * statut. Écriture gardée : un article parti en génération n'est pas écrasé.
 */
async function abandonnerReliquat(id: string, motif: "archivage" | "suppression"): Promise<number> {
  if (motif === "archivage") {
    const campagne = await prisma.coverageCampaign.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!campagne || !TERMINAL_CAMPAIGN_STATUSES.includes(campagne.status)) return 0;
  }
  const enFile = await prisma.contentGenJob.findMany({
    where: { campaignId: id, status: "queued" },
    select: { id: true },
    take: 5000,
  });
  if (enFile.length === 0) return 0;
  const ids = enFile.map((j) => j.id);
  const { count } = await prisma.contentGenJob.updateMany({
    where: { id: { in: ids }, status: "queued" },
    data: {
      status: "cancelled",
      errorMessage: `Campagne ${id} : ${motif}`,
      completedAt: new Date(),
    },
  });
  if (count === 0) return 0;
  await rendreFichesDesJobsAnnules(ids);
  const queue = getContentGenQueue();
  if (queue) {
    const annules = await prisma.contentGenJob.findMany({
      where: { id: { in: ids }, status: "cancelled" },
      select: { id: true },
    });
    for (const job of annules) {
      try {
        const bullJob = await queue.getJob(`gen-${job.id}`);
        if (bullJob && (await bullJob.getState()) !== "active") await bullJob.remove();
        await retirerRegenerationQualite(queue, job.id);
      } catch {
        // Best-effort : le worker ignore l'entrée d'un job annulé.
      }
    }
  }
  return count;
}

/** Archive une campagne (la masque de la liste par défaut). Réversible. */
export async function archiveCampaign(id: string): Promise<void> {
  const session = await requireAdmin();
  CoverageCampaignIdSchema.parse(id);
  const avant = await prisma.coverageCampaign.findUnique({
    where: { id },
    select: { recurringSchedule: true },
  });
  // Une campagne archivée n'écrit plus : active ou programmée, elle passe en pause dans la même
  // écriture, avec `pausedAt` comme pour une mise en pause. Les deux écritures sont gardées sur le
  // statut : s'il change entre elles, aucune ne touche de ligne et on recommence.
  const maintenant = new Date();
  const actifs: CoverageStatus[] = ["running", "scheduled"];
  let archivee = false;
  for (let essai = 0; essai < 3 && !archivee; essai += 1) {
    const miseEnPause = await prisma.coverageCampaign.updateMany({
      where: { id, status: { in: actifs } },
      data: { archivedAt: maintenant, status: "paused", pausedAt: maintenant },
    });
    if (miseEnPause.count > 0) {
      await purgerFileCampagne(id, avant?.recurringSchedule);
      archivee = true;
    } else {
      const telle = await prisma.coverageCampaign.updateMany({
        where: { id, status: { notIn: actifs } },
        data: { archivedAt: maintenant },
      });
      archivee = telle.count > 0;
    }
  }
  if (!archivee) throw new Error("campaign_changed");
  // Terminée : plus aucune reprise possible, ses articles en file sont abandonnés.
  const cancelledJobs = await abandonnerReliquat(id, "archivage");
  revalidatePath(adminBase());
  revalidatePath(`${adminBase()}/${id}`);
  await logActivity({
    session,
    action: "content-gen.campaign.archive",
    targetType: "CoverageCampaign",
    targetId: id,
    ...(cancelledJobs > 0 ? { changes: { cancelledJobs } } : {}),
  });
}

/**
 * Désarchive une campagne. Statut inchangé, sauf une ancienne campagne restée active ou programmée
 * sous archive : elle revient en pause, sa reprise repasse par le contrôle du budget.
 */
export async function unarchiveCampaign(id: string): Promise<void> {
  const session = await requireAdmin();
  CoverageCampaignIdSchema.parse(id);
  const miseEnPause = await prisma.coverageCampaign.updateMany({
    where: { id, status: { in: ["running", "scheduled"] }, archivedAt: { not: null } },
    data: { archivedAt: null, status: "paused", pausedAt: new Date() },
  });
  if (miseEnPause.count === 0) {
    await prisma.coverageCampaign.update({ where: { id }, data: { archivedAt: null } });
  }
  revalidatePath(adminBase());
  revalidatePath(`${adminBase()}/${id}`);
  await logActivity({
    session,
    action: "content-gen.campaign.unarchive",
    targetType: "CoverageCampaign",
    targetId: id,
  });
}

/**
 * Supprime DÉFINITIVEMENT une campagne (irréversible — elle ne pourra plus être
 * réactivée). Choix Will 2026-07-03 : on DÉTACHE ses jobs (campaignId → null)
 * plutôt que de les supprimer → jobs de génération ET articles publiés SURVIVENT
 * (Article.campaignId est une simple chaîne, pas une FK). Le detach satisfait la
 * FK ContentGenJob.campaignId (onDelete par défaut = Restrict) : plus aucun job
 * ne référence la campagne au moment du delete. Transaction atomique.
 */
export async function deleteCampaignPermanently(
  id: string,
): Promise<{ ok: true; detachedJobs: number } | { ok: false; message: string }> {
  const session = await requireAdmin();
  const refus = refusEditeur(session.role);
  if (refus) return refus;
  CoverageCampaignIdSchema.parse(id);
  const campaign = await prisma.coverageCampaign.findUnique({
    where: { id },
    select: { recurringSchedule: true },
  });
  // Avant le détachement : ensuite plus rien ne relie ces jobs à la campagne.
  await abandonnerReliquat(id, "suppression");
  const [detach] = await prisma.$transaction([
    prisma.contentGenJob.updateMany({ where: { campaignId: id }, data: { campaignId: null } }),
    prisma.coverageCampaign.delete({ where: { id } }),
  ]);
  // Best-effort : retirer un éventuel repeatable BullMQ (campagne récurrente).
  if (campaign?.recurringSchedule) {
    const queue = getContentGenQueue();
    if (queue) {
      try {
        await queue.removeRepeatable(
          `campaign-${id}-recurring`,
          {
            pattern: campaign.recurringSchedule,
            tz: "Europe/Paris",
          },
          // Le répétable a été posé avec ce jobId : sans lui, rien n'est retiré.
          `campaign-${id}-recurring`,
        );
      } catch (err) {
        console.warn(`[deleteCampaignPermanently] removeRepeatable failed for ${id}:`, err);
      }
    }
  }
  revalidatePath(adminBase());
  await logActivity({
    session,
    action: "content-gen.campaign.delete",
    targetType: "CoverageCampaign",
    targetId: id,
    changes: { detachedJobs: detach.count, soc2: "CAMPAIGN_HARD_DELETE" },
  });
  return { ok: true, detachedJobs: detach.count };
}
