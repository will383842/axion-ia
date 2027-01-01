/**
 * Content Generator — Jobs admin actions (admin /jobs, /jobs/[id], /queue).
 *
 * § 12.1 + § 13 master prompt. Lecture filtrée + retry / cancel / duplicate.
 * Le pick-up effectif reste dans le worker (Sprint 1 livré) — ici on
 * manipule la table ContentGenJob.
 */

"use server";

import {
  estRetireJamaisPublie,
  MESSAGE_RETIRE,
} from "@/server/content-gen/publication/retrait-marque";
import { CREATEUR_DEPOT } from "@/server/content-gen/depot/depot";
import { estJobEssaiClaude } from "@/server/content-gen/essai-claude";
import { estJobPorteur } from "@/server/content-gen/providers/job-porteur";
import { libererIntentionsDeJobsEcartes } from "@/server/content-gen/porte-qualite-contexte-reel-io";
import * as Sentry from "@sentry/nextjs";

import { Queue } from "bullmq";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type {
  ContentGenJobStatus,
  ContentType,
  ServiceSector,
} from "../../../../prisma/generated/client";
import { periodeVersBornes } from "@/server/content-gen/shared/jobs-period";
import { logActivity } from "@/server/content-gen/shared/activity-log";
import { rendreFicheSansEchec } from "@/server/content-gen/quality/demande-humaine-io";
// Fix 2026-08-15 (audit e2e) — options par défaut partagées : sans elles, les
// files ad-hoc créées ici héritaient du défaut BullMQ (1 seule tentative).
import { CONTENT_GEN_JOB_OPTIONS } from "@/server/content-gen/queue/job-options";
// Fix 2026-08-15 (audit e2e) — motif remove-then-enqueue + DB→queued + retryCount
// centralisé : la mutation DB n'a lieu qu'APRÈS la vérification d'un job en vol,
// ce qui élimine la fenêtre « queued en DB, absent de Redis » (zombie).
import {
  estArticleChaineTermine,
  remettreArticleEnRelecture,
} from "@/server/content-gen/recovery/article-a-relire";
import {
  requeueContentGenJob,
  retirerRegenerationQualite,
} from "@/server/content-gen/recovery/backlog-recovery";
import { PREFIXE_CLE_PLAN_365 } from "@/server/content-gen/plan-365/plan-365";
// Audit UX 2026-08-01 — colonne « Titre » sur la liste des jobs (repli sûr
// tant que le job n'a pas fini de générer, cf. docblock `extractJobTitle`).
import { CONTENT_TYPE_LABELS_FR, extractJobTitle } from "@/server/content-gen/shared/admin-labels";
import type { ResultatAction } from "./_roles";
import {
  campagneArretee,
  campagneFermee,
  JOB_DE_CAMPAGNE_EN_PAUSE,
  JOB_DE_CAMPAGNE_FERMEE,
  JOB_HORS_CAMPAGNE_ARRETEE,
  idsJobsCampagneSupprimee,
  MESSAGE_CAMPAGNE_EN_PAUSE,
  MESSAGE_CAMPAGNE_FERMEE,
} from "@/server/content-gen/campaigns/campagne-arretee";
import { filtreEchecsRecents } from "@/server/content-gen/shared/fenetre-echecs-recents";
import { requireAdmin, requireSuperAdmin } from "./_auth";

// Sprint Final P1-3 — Zod runtime validation des inputs Server Actions.
const JobIdSchema = z.string().min(1).max(64);
// Fix 2026-08-15 (audit e2e, E10) — le schéma omettait `generating_text`,
// `generating_image` et `running_qa`, pourtant présents dans l'enum Prisma
// ContentGenJobStatus (14 valeurs) : filtrer la liste sur un job dans un de ces
// états faisait échouer la validation Zod. Aligné sur `prisma/schema.prisma`.
const ContentGenJobStatusSchema = z.enum([
  "queued",
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
  "needs_review",
  "approved",
  "publishing",
  "published",
  "failed",
  "cancelled",
  "quality_improving",
  "quarantined_critical",
  "quarantined_factcheck",
]);
// Les 22 types de l'enum (SSOT des libellés) : l'ancienne liste de 9 faisait échouer le filtre sur les 13 autres.
const ContentTypeSchema = z.enum(
  Object.keys(CONTENT_TYPE_LABELS_FR) as [ContentType, ...ContentType[]],
);
const ServiceSectorSchema = z.enum([
  "interventions_formations",
  "audits",
  "implementations",
  "un_a_un",
  "sites_web_augmentes",
]);
const JobsListFiltersSchema = z
  .object({
    status: ContentGenJobStatusSchema.optional(),
    contentType: ContentTypeSchema.optional(),
    templateId: z.string().min(1).max(64).optional(),
    campaignId: z.string().min(1).max(64).optional(),
    serviceSector: ServiceSectorSchema.optional(),
    anchorVilleSlug: z.string().min(1).max(120).optional(),
    search: z.string().max(500).optional(),
    dateDebut: z.string().max(10).optional(),
    dateFin: z.string().max(10).optional(),
    echecsRecents: z.boolean().optional(),
    enPanne: z.boolean().optional(),
    page: z.number().int().min(1).max(100_000).optional(),
  })
  .strict();

function adminBase(): string {
  return `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/jobs`;
}

// Lazy singleton Queue (évite ouverture connexion Redis quand pas appelé)
let contentGenQueue: Queue | null = null;
function getContentGenQueue(): Queue | null {
  if (contentGenQueue) return contentGenQueue;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return null;
  // Fix 2026-08-15 (audit e2e) — `defaultJobOptions` partagées : sans elles la
  // file héritait du défaut BullMQ (1 tentative, pas de backoff) et un job qui
  // rencontrait le kill switch échouait définitivement au premier essai.
  contentGenQueue = new Queue("content-gen", {
    connection: { url: redisUrl },
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  return contentGenQueue;
}

/**
 * Fix 2026-08-15 (audit e2e, E1/E7) — le re-enfilage lui-même vit désormais dans
 * `requeueContentGenJob` (module partagé `backlog-recovery.ts`), qui applique le
 * motif remove-then-enqueue anti-zombie (cf. fix 2026-07-17 : BullMQ ignore
 * silencieusement un `add` dont la clé `gen-${id}` existe déjà) ET ne passe la DB
 * à `queued` qu'après la vérification d'un job en vol. Ici on ne garde que les
 * GARDES métier, évaluées AVANT toute mutation :
 *
 *  - `landing_ville` : CLI-only, hors REGISTRY worker (« No generator
 *    registered ») — l'ancien code refusait EN SILENCE après avoir passé la DB à
 *    `queued`, fabriquant un zombie garanti + un faux succès pour l'admin ;
 *  - statuts terminaux incohérents : rejouer un job `published` re-générerait ET
 *    re-publierait par-dessus un contenu en ligne ;
 *  - REDIS_URL absent : l'ancien code muait la DB puis abandonnait en silence.
 *
 * Chaque refus REMONTE une erreur claire à l'appelant — jamais de faux succès.
 */
const RETRYABLE_JOB_STATUSES: ReadonlyArray<ContentGenJobStatus> = [
  "failed",
  "cancelled",
  // E8 : les quarantaines doivent avoir une issue autre que la suppression
  // définitive (slot de campagne consommé à vie → contenu perdu à jamais).
  "quarantined_critical",
  "quarantined_factcheck",
];

export interface JobsListFilters {
  readonly status?: ContentGenJobStatus;
  readonly contentType?: ContentType;
  readonly templateId?: string;
  readonly campaignId?: string;
  readonly serviceSector?: ServiceSector;
  readonly anchorVilleSlug?: string;
  readonly search?: string;
  /** Période (AAAA-MM-JJ, bornes incluses) sur la date de création. */
  readonly dateDebut?: string;
  readonly dateFin?: string;
  /** Vue de la notification « jobs en échec » : même règle que le compteur. */
  readonly echecsRecents?: boolean;
  /** En échec ou mis de côté, quelle que soit la date (lien « En panne » d'une campagne). */
  readonly enPanne?: boolean;
  readonly page?: number;
}

export interface JobRow {
  readonly id: string;
  readonly contentType: ContentType;
  readonly status: ContentGenJobStatus;
  readonly priority: number;
  /** Titre du contenu généré (extrait de `outputJsonRaw.title`) — `null` tant
   * que le job n'a pas terminé sa génération (audit UX 2026-08-01, § Défaut 1). */
  readonly title: string | null;
  readonly anchorVilleSlug: string | null;
  readonly anchorRegionSlug: string | null;
  readonly templateId: string | null;
  readonly campaignId: string | null;
  readonly serviceSector: ServiceSector | null;
  readonly qualityScore: number | null;
  readonly seoScore: number | null;
  readonly costUsd: string | null;
  readonly durationMs: number | null;
  readonly errorMessage: string | null;
  readonly createdAt: Date;
  /** Fin, sinon début, de la dernière exécution : ce qui place un vieux job dans « échecs récents ». */
  readonly dernierEssaiAt: Date | null;
}

export interface JobsListResult {
  readonly rows: ReadonlyArray<JobRow>;
  readonly total: number;
  readonly page: number;
  readonly totalPages: number;
}

const PAGE_SIZE = 50;

export async function listJobs(filters: JobsListFilters = {}): Promise<JobsListResult> {
  // Fix 2026-08-15 (audit e2e, E5) — "use server" fait de chaque export un
  // endpoint POST public : sans garde, cette lecture exposait toute la table
  // des jobs à un appelant non authentifié.
  await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  JobsListFiltersSchema.parse(filters);
  const page = Math.max(1, filters.page ?? 1);
  const periode = periodeVersBornes(filters.dateDebut, filters.dateFin);
  const where = {
    ...(periode.gte || periode.lt ? { createdAt: periode } : {}),
    // Sous `AND` : ne pas écraser le `status` ni le `OR` de la recherche.
    ...(filters.echecsRecents ? { AND: [filtreEchecsRecents()] } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.enPanne
      ? {
          status: {
            in: [
              "failed",
              "quarantined_critical",
              "quarantined_factcheck",
            ] as ContentGenJobStatus[],
          },
        }
      : {}),
    ...(filters.contentType ? { contentType: filters.contentType } : {}),
    ...(filters.templateId ? { templateId: filters.templateId } : {}),
    ...(filters.campaignId ? { campaignId: filters.campaignId } : {}),
    // Filtre secteur indirect via la relation campaign. Jobs orphelins
    // (landing direct ou RSS) sont exclus quand un secteur est filtré.
    ...(filters.serviceSector
      ? { campaign: { is: { serviceSector: filters.serviceSector } } }
      : {}),
    ...(filters.anchorVilleSlug ? { anchorVilleSlug: filters.anchorVilleSlug } : {}),
    ...(filters.search
      ? {
          OR: [
            { id: { contains: filters.search } },
            { anchorVilleSlug: { contains: filters.search.toLowerCase() } },
          ],
        }
      : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.contentGenJob.count({ where }),
    prisma.contentGenJob.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { campaign: { select: { serviceSector: true } } },
    }),
  ]);
  return {
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    rows: rows.map((r) => ({
      id: r.id,
      contentType: r.contentType,
      status: r.status,
      priority: r.priority,
      title: extractJobTitle(r.outputJsonRaw),
      anchorVilleSlug: r.anchorVilleSlug,
      anchorRegionSlug: r.anchorRegionSlug,
      templateId: r.templateId,
      campaignId: r.campaignId,
      serviceSector: r.campaign?.serviceSector ?? null,
      qualityScore: r.qualityScore,
      seoScore: r.seoScore,
      costUsd: r.costUsd ? r.costUsd.toString() : null,
      durationMs: r.durationMs,
      errorMessage: r.errorMessage,
      createdAt: r.createdAt,
      dernierEssaiAt: r.completedAt ?? r.startedAt,
    })),
  };
}

export async function getJob(id: string) {
  // Fix 2026-08-15 (audit e2e, E5) — sans garde, cette lecture renvoyait
  // l'`outputJsonRaw` complet + 100 logs à un appelant non authentifié.
  await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  JobIdSchema.parse(id);
  const r = await prisma.contentGenJob.findUnique({
    where: { id },
    include: {
      template: true,
      logs: { orderBy: { timestamp: "desc" }, take: 100 },
      reviewQueue: true,
    },
  });
  return r;
}

export async function retryJob(id: string): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  JobIdSchema.parse(id);
  try {
    // Fix 2026-08-15 (audit e2e, E1/E7) — TOUTES les gardes AVANT la mutation DB.
    // L'ancien code passait le statut à `queued` PUIS appelait un enqueue qui
    // pouvait refuser en silence (landing_ville CLI-only, REDIS_URL absent,
    // job en vol) : job zombie garanti + faux succès affiché à l'admin.
    // Lot E2 : un refus métier est RENVOYÉ (Next masque le texte d'une erreur levée) ;
    // une erreur technique (Redis absent, base) reste levée.
    const dbJob = await prisma.contentGenJob.findUnique({
      where: { id },
      select: {
        id: true,
        idempotencyKey: true,
        status: true,
        contentType: true,
        targetSearchIntent: true,
        inputPayload: true,
        retryCount: true,
        outputJsonRaw: true,
        campaign: { select: { status: true, archivedAt: true } },
      },
    });
    if (!dbJob) {
      return { ok: false, message: "Cette génération n'existe plus." };
    }
    if (estRetireJamaisPublie(dbJob.outputJsonRaw)) {
      return { ok: false, message: MESSAGE_RETIRE };
    }
    if (dbJob.idempotencyKey.startsWith(PREFIXE_CLE_PLAN_365)) {
      return {
        ok: false,
        message: "Ce sujet se relance depuis Réglages, Rythme (sujets bloqués).",
      };
    }
    if (estJobPorteur(dbJob)) {
      return {
        ok: false,
        message: "Cette ligne sert seulement à réserver la dépense : elle ne se relance pas.",
      };
    }
    if (estJobEssaiClaude(dbJob)) {
      return {
        ok: false,
        message: "Ce brouillon d'essai ne se relance jamais : il pourrait être publié par erreur.",
      };
    }
    if (dbJob.contentType === "landing_ville") {
      return { ok: false, message: "Ce type de page ne se relance pas depuis cet écran." };
    }
    if (!RETRYABLE_JOB_STATUSES.includes(dbJob.status)) {
      return {
        ok: false,
        message:
          "Seules les générations en échec, annulées ou mises de côté peuvent être relancées.",
      };
    }
    if (estArticleChaineTermine(dbJob.outputJsonRaw)) {
      if (!(await remettreArticleEnRelecture(id, dbJob.status))) {
        return { ok: false, message: "La génération vient de changer d'état : rechargez la page." };
      }
      revalidatePath(adminBase());
      revalidatePath(`${adminBase()}/${id}`);
      await logActivity({
        session,
        action: "content-gen.job.retry",
        targetType: "ContentGenJob",
        targetId: id,
      });
      return {
        ok: true,
        message: "Article déjà rédigé : il est remis en relecture, sans nouvel appel payant.",
      };
    }
    // Campagne annulée ou archivée : refus AVANT toute écriture et tout effacement du brouillon.
    if (campagneFermee(dbJob.campaign)) {
      return { ok: false, message: MESSAGE_CAMPAGNE_FERMEE };
    }
    // En pause : de même, le brouillon reste, et l'on dit de reprendre la campagne.
    if (dbJob.campaign && campagneArretee(dbJob.campaign)) {
      return { ok: false, message: MESSAGE_CAMPAGNE_EN_PAUSE };
    }
    const queue = getContentGenQueue();
    if (!queue) {
      throw new Error(
        "redis_indisponible : REDIS_URL absent — impossible d'enfiler le job, rien n'a été modifié.",
      );
    }
    // Le module partagé ne passe la DB à `queued` qu'APRÈS la vérification d'un
    // job en vol : aucune fenêtre d'état incohérent.
    const enfile = await requeueContentGenJob(queue, dbJob, { effacerBrouillon: true });
    if (!enfile) {
      return {
        ok: false,
        message:
          "Relance impossible : la génération est déjà en cours, ou son état n'a pas pu être relu. La relance n'a pas eu lieu (le brouillon a pu être effacé), réessayez.",
      };
    }
    revalidatePath(adminBase());
    revalidatePath(`${adminBase()}/${id}`);
    await logActivity({
      session,
      action: "content-gen.job.retry",
      targetType: "ContentGenJob",
      targetId: id,
    });
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "retryJob" } });
    throw e;
  }
}

export async function cancelJob(id: string): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  JobIdSchema.parse(id);
  try {
    // Fix 2026-08-15 (audit e2e, E7) — refuse les transitions depuis un statut
    // terminal : annuler un job `published` écrasait son statut en `cancelled`
    // alors que le contenu reste en ligne (état menteur). `updateMany` filtré
    // = atomique, pas de fenêtre entre lecture et écriture.
    // Un job `failed` reste annulable : sans cela, le drain des échecs relançables pouvait le
    // réveiller et il ne s'arrêtait plus.
    const res = await prisma.contentGenJob.updateMany({
      where: { id, status: { notIn: ["published", "cancelled"] } },
      data: {
        status: "cancelled",
        errorMessage: "Annulé manuellement par admin",
        completedAt: new Date(),
      },
    });
    if (res.count === 0) {
      return {
        ok: false,
        message:
          "Cette génération est introuvable ou déjà terminée (publiée ou annulée) : rien n'a été modifié.",
      };
    }
    // Un texte à corriger ne reste pas bloqué en `needs_edits` derrière un job annulé.
    await rendreFicheSansEchec(id);
    // Le sujet réservé par ce job redevient libre.
    await libererIntentionsDeJobsEcartes([id]);
    // Best-effort : si un job BullMQ est encore waiting/delayed, on le purge.
    const queue = getContentGenQueue();
    if (queue) {
      try {
        const bullJob = await queue.getJob(`gen-${id}`);
        if (bullJob) await bullJob.remove();
      } catch {
        // Le job est peut-être en cours (active) — laisse le worker finir.
      }
      // Régénération de la boucle qualité éventuellement reportée dans la même file.
      await retirerRegenerationQualite(queue, id);
    }
    revalidatePath(adminBase());
    revalidatePath(`${adminBase()}/${id}`);
    await logActivity({
      session,
      action: "content-gen.job.cancel",
      targetType: "ContentGenJob",
      targetId: id,
    });
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "cancelJob" } });
    throw e;
  }
}

/**
 * Sprint A-suite P6 — Item 2. Compte les jobs en état failed ou quarantined
 * RÉCENTS (30 derniers jours). Utilisé par le badge rouge sidebar.
 */
export async function getFailedJobsCount(): Promise<number> {
  // Fix 2026-08-15 (audit e2e, E5) — endpoint POST public sans garde.
  await requireAdmin();
  // 2026-09-02 — la console affichait trois chiffres pour « les échecs » :
  // 1 453 (badge, jobs de campagne seulement), 1 462 (`failed` nus) et 1 482
  // (bouton de suppression, échecs + quarantaines). Le badge excluait sans
  // raison les jobs hors campagne (RSS, enfilage direct) : il s'aligne sur le
  // périmètre du bouton qu'il annonce.
  // 2026-10-07 (demande de Will : « fais le ménage ») — le badge comptait 1 363
  // échecs dont 92 % dataient de juillet (quota OpenAI) : un rouge permanent qui
  // cache les vrais incidents. Il ne compte plus que les échecs des
  // FENETRE_ECHECS_RECENTS_JOURS derniers jours. RIEN n'est supprimé ni annulé :
  // annuler un job creuse un trou définitif dans le plan (plan-order.spec.ts),
  // et la liste complète des échecs reste consultable dans Génération de contenu.
  // La date retenue et ses limites : voir `filtreEchecsRecents` (partagé avec `listJobs`).
  return prisma.contentGenJob.count({ where: filtreEchecsRecents() });
}

/**
 * Date du dernier échec parmi ceux que compte `getFailedJobsCount` (notification
 * de la cloche). `completedAt` date l'échec ; les anciennes lignes qui ne l'ont
 * pas retombent sur la prise ou la création. Jamais `updatedAt`.
 */
export async function getDateDernierEchec(): Promise<Date | null> {
  await requireAdmin();
  const { _max } = await prisma.contentGenJob.aggregate({
    where: filtreEchecsRecents(),
    _max: { completedAt: true, startedAt: true, createdAt: true },
  });
  const dates = [_max.completedAt, _max.startedAt, _max.createdAt]
    .filter((d): d is Date => d !== null)
    .map((d) => d.getTime());
  return dates.length ? new Date(Math.max(...dates)) : null;
}

/** Résultat d'un geste « en lot » : le nombre traité, ou un refus lisible (jamais une erreur levée). */
export type ResultatLot =
  | { readonly ok: true; readonly count: number; readonly message: string }
  | { readonly ok: false; readonly message: string };

const pluriel = (n: number, mot: string, fin: string) =>
  `${n} ${mot}${n > 1 ? "s" : ""} ${fin}${n > 1 ? "s" : ""}`;

export async function retryAllFailed(): Promise<ResultatLot> {
  const session = await requireAdmin();
  try {
    // Fix 2026-08-15 (audit e2e, E1) — REDIS_URL absent : l'ancien chemin muait
    // la DB puis abandonnait en silence job par job. On refuse d'emblée.
    const queue = getContentGenQueue();
    if (!queue) {
      return {
        ok: false,
        message: "La file de génération est injoignable (REDIS_URL absent) : rien n'a été relancé.",
      };
    }
    // Fix 2026-08-15 (audit e2e, E1/E2) — les `landing_ville` sont exclus dès la
    // requête : CLI-only, l'enqueue les refusait en silence tout en les comptant
    // comme « relancés » (compteur menteur) et en les laissant zombies.
    const echecs = {
      status: "failed",
      contentType: { not: "landing_ville" },
      // Les sujets du plan 365 ont leur reprise (cadence de 5 par jour + budget) : jamais en rafale ici.
      NOT: { idempotencyKey: { startsWith: PREFIXE_CLE_PLAN_365 } },
    } as const;
    // Campagne supprimée : jamais relancée en lot.
    const detaches = await idsJobsCampagneSupprimee(prisma, echecs);
    // Campagnes annulées ou archivées : écartées dans la requête (ni effacement ni relance), et dites.
    const [fermes, enPause] = await Promise.all([
      prisma.contentGenJob.count({ where: { ...echecs, ...JOB_DE_CAMPAGNE_FERMEE } }),
      prisma.contentGenJob.count({ where: { ...echecs, ...JOB_DE_CAMPAGNE_EN_PAUSE } }),
    ]);
    const mentionIgnores =
      (detaches.length > 0
        ? ` ${detaches.length} échec(s) ignoré(s) : leur campagne a été supprimée (relance un par un possible).`
        : "") +
      (fermes > 0 ? ` ${fermes} échec(s) ignoré(s) : leur campagne est annulée ou archivée.` : "") +
      (enPause > 0
        ? ` ${enPause} échec(s) ignoré(s) : leur campagne est en pause, reprenez-la d'abord.`
        : "");
    const failed = await prisma.contentGenJob.findMany({
      where: {
        ...echecs,
        ...JOB_HORS_CAMPAGNE_ARRETEE,
        ...(detaches.length > 0 ? { id: { notIn: detaches } } : {}),
      },
      select: {
        id: true,
        contentType: true,
        targetSearchIntent: true,
        inputPayload: true,
        retryCount: true,
        outputJsonRaw: true,
      },
      take: 500, // cap raisonnable pour éviter saturation BullMQ d'un coup
    });
    if (failed.length === 0) {
      revalidatePath(adminBase());
      return { ok: true, count: 0, message: `Aucun job en échec à relancer.${mentionIgnores}` };
    }
    // Fix 2026-08-15 (audit e2e, E2) — plus d'`updateMany` en amont : chaque job
    // ne passe à `queued` qu'au moment de son PROPRE enfilage réussi (via le
    // module partagé `requeueContentGenJob`). Le compteur retourné ne compte que
    // les vrais enfilements ; les skips (job déjà en vol) et les erreurs sont
    // distingués dans les logs et le journal d'activité.
    let enqueued = 0;
    let aRelire = 0;
    const skippedInFlight: string[] = [];
    const notEnqueued: string[] = [];
    for (const f of failed) {
      try {
        // Fix 2026-07-17 (conservé) — isolation par job : une exception au job k
        // ne doit pas empêcher k+1..N d'être repris.
        if (estArticleChaineTermine(f.outputJsonRaw)) {
          if (await remettreArticleEnRelecture(f.id, "failed")) aRelire++;
          continue;
        }
        const enfile = await requeueContentGenJob(queue, f, { effacerBrouillon: true });
        if (enfile) enqueued++;
        else skippedInFlight.push(f.id);
      } catch (e) {
        notEnqueued.push(f.id);
        Sentry.captureException(e, {
          tags: { area: "content-gen", action: "retryAllFailed.enqueue" },
          extra: { contentGenJobId: f.id },
        });
      }
    }
    if (skippedInFlight.length > 0) {
      console.warn(
        `[jobs.retryAllFailed] ${skippedInFlight.length}/${failed.length} jobs déjà en vol dans BullMQ (non touchés) : ${skippedInFlight.join(", ")}`,
      );
    }
    if (notEnqueued.length > 0) {
      console.warn(
        `[jobs.retryAllFailed] ${notEnqueued.length}/${failed.length} jobs non ré-enfilés (repris par le balayage de reprise s'ils sont restés queued) : ${notEnqueued.join(", ")}`,
      );
    }
    revalidatePath(adminBase());
    await logActivity({
      session,
      action: "content-gen.job.retry-bulk",
      targetType: "ContentGenJob",
      changes: {
        count: enqueued,
        remisEnRelecture: aRelire,
        selected: failed.length,
        skippedInFlight: skippedInFlight.length,
        notEnqueued: notEnqueued.length,
      },
    });
    return {
      ok: true,
      count: enqueued,
      message:
        `${pluriel(enqueued, "job", "relancé")}.` +
        (aRelire > 0
          ? ` ${aRelire} article(s) déjà rédigé(s) remis en relecture, sans nouvel appel payant.`
          : "") +
        (skippedInFlight.length > 0
          ? ` ${skippedInFlight.length} déjà en cours (non touchés).`
          : "") +
        (notEnqueued.length > 0
          ? ` ${notEnqueued.length} non remis en file (repris par le balayage).`
          : "") +
        mentionIgnores,
    };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "retryAllFailed" } });
    throw e;
  }
}

// Fix 2026-08-15 (audit e2e, E3) — statuts visés par la suppression, partagés
// entre le compteur (affiché à l'admin) et la suppression (qui exige ce compte
// exact en confirmation).
const DELETABLE_JOB_STATUSES: ReadonlyArray<ContentGenJobStatus> = [
  "failed",
  "quarantined_critical",
  "quarantined_factcheck",
];

/**
 * Filtre commun du compteur et de la suppression (F130). Sont EXCLUS : les jobs du dépôt manuel
 * (texte humain) et ceux dont l'id est le `generatedByJobId` d'un article : les supprimer ferait
 * perdre à l'article la preuve de son origine (il deviendrait « origine inconnue », non régénérable).
 */
async function filtreJobsSupprimables() {
  const lies = await prisma.article.findMany({
    where: { generatedByJobId: { not: null } },
    select: { generatedByJobId: true },
    distinct: ["generatedByJobId"],
  });
  const idsLies = lies.map((a) => a.generatedByJobId).filter((v): v is string => !!v);
  return {
    status: { in: [...DELETABLE_JOB_STATUSES] },
    // `not` seul écarterait aussi les `createdBy` NULL en SQL : on les garde explicitement.
    OR: [{ createdBy: null }, { createdBy: { not: CREATEUR_DEPOT } }],
    ...(idsLies.length > 0 ? { id: { notIn: idsLies } } : {}),
  };
}

/**
 * Compte les jobs que `deleteFailedJobs` supprimerait. Fix 2026-08-15 (E3) —
 * sert à afficher le nombre exact dans l'UI de confirmation : l'admin doit le
 * retaper pour que la suppression soit acceptée.
 */
export async function countDeletableFailedJobs(): Promise<number> {
  // Fix 2026-08-15 (audit e2e, E5) — endpoint POST public sans garde sinon.
  await requireAdmin();
  return prisma.contentGenJob.count({ where: await filtreJobsSupprimables() });
}

/**
 * Supprime les jobs en échec/bloqués (nettoyage console — 2026-07-02). Ce sont
 * des tentatives ratées SANS contenu publié. Suppression sûre côté relations :
 *  - GenerationLog.jobId + ReviewQueue.jobId sont en onDelete: Cascade (purgés
 *    automatiquement) ;
 *  - Article.generatedByJobId est une simple chaîne (pas de FK) → aucun article
 *    publié n'est impacté.
 *
 * ⚠️ Fix 2026-08-15 (audit e2e, E3) — cette suppression est DÉFINITIVE au sens
 * métier : un slot de campagne est consommé À VIE (`generatedCount` ne
 * redescend jamais, l'orchestrateur ne repasse jamais sur un slot servi).
 * Supprimer un job en échec, c'est renoncer À JAMAIS à son contenu — alors que
 * la majorité des échecs (pannes de crédit provider) sont régénérables via
 * retry. D'où trois gardes cumulées :
 *  1. `requireSuperAdmin` (un rôle `editor` pouvait détruire 1 500 contenus) ;
 *  2. confirmation obligatoire : l'appelant doit fournir le NOMBRE EXACT de
 *     jobs à supprimer — un POST accidentel ou une UI périmée ne détruit rien ;
 *  3. suppression par liste d'ids figée au moment de la vérification (pas de
 *     `deleteMany` sur statuts, qui pourrait embarquer des jobs apparus entre
 *     le comptage et le clic).
 * Retourne le nombre de jobs supprimés.
 */
export async function deleteFailedJobs(confirmationCount: number): Promise<ResultatLot> {
  const session = await requireSuperAdmin();
  z.number().int().min(0).max(1_000_000).parse(confirmationCount);
  try {
    const rows = await prisma.contentGenJob.findMany({
      where: await filtreJobsSupprimables(),
      select: { id: true },
    });
    if (rows.length !== confirmationCount) {
      return {
        ok: false,
        message:
          `${rows.length} jobs seraient supprimés définitivement, mais la confirmation portait sur ` +
          `${confirmationCount}. Rien n'a été supprimé : rechargez la page et retapez le nombre exact affiché.`,
      };
    }
    if (rows.length === 0) return { ok: true, count: 0, message: "Aucun job à supprimer." };
    const res = await prisma.contentGenJob.deleteMany({
      where: { id: { in: rows.map((r) => r.id) } },
    });
    revalidatePath(adminBase());
    await logActivity({
      session,
      action: "content-gen.job.delete-failed-bulk",
      targetType: "ContentGenJob",
      changes: { count: res.count, confirmationCount },
    });
    return { ok: true, count: res.count, message: `${pluriel(res.count, "job", "supprimé")}.` };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "deleteFailedJobs" } });
    throw e;
  }
}
