/**
 * Content Generator — Review queue actions (admin /review-queue, /publications-status).
 *
 * § 14 master prompt — workflow tier-2 → tier-1 par Will. Approve / Reject /
 * Re-generate / Promote. Le worker `content-publish-worker` (Sprint 4) lit
 * `ReviewQueue.status='approved'` pour appliquer la promotion (writeArticle
 * + revalidatePath + IndexNow ping).
 */

"use server";

import { headers } from "next/headers";
import { ipVisiteurOuNull } from "@/lib/client-ip";
import { separerCible } from "@/server/content-gen/shared/activity-log-writer";
import { LIMITE_APPROBATION_MASSE } from "@/server/content-gen/shared/limite-approbation-masse";
import {
  CLE_DEROGATION_RESERVES,
  MOTIF_MAX_CARACTERES,
  demanderDerogation,
  resumeDerogation,
  retirerDerogation,
  type DerogationReserves,
} from "@/server/content-gen/fact-check/derogation-reserves";
import {
  controlerSurfacePublication,
  resumerViolations,
} from "@/server/content-gen/quality/barrieres-publication";
import {
  adresseCorrigee,
  garderAdresseCorrigee,
  refusDePublication,
  type JobAPublier,
} from "@/server/content-gen/publication/adresse-finale";
import {
  CLE_FORCAGE_SOUS_SEUIL,
  MOTIF_MAX_FORCAGE,
  evaluerForcageSousSeuil,
  resumeForcage,
  type ForcageSousSeuil,
} from "@/server/content-gen/quality/forcage-sous-seuil";
import { readContentGenConfigDirect } from "@/server/content-gen/config-store";
import {
  QUALITY_LOOP_DEFAUTS,
  messageSousSeuil,
  seuilMinDepuisReglage,
  type ReglagesBoucleQualite,
} from "@/server/content-gen/quality/reglages-boucle-defauts";
import { depenseDuMois, refusDemande } from "@/server/content-gen/quality/demande-humaine";
import { CREATEUR_DEPOT } from "@/server/content-gen/depot/depot";
import {
  campagneArretee,
  campagneFermee,
  MESSAGE_CAMPAGNE_EN_PAUSE,
  MESSAGE_CAMPAGNE_FERMEE,
} from "@/server/content-gen/campaigns/campagne-arretee";
import { estJobEssaiClaude } from "@/server/content-gen/essai-claude";
import type { ResultatAction } from "./_roles";
import { porteABlancPourFiche } from "@/server/content-gen/porte-qualite-a-blanc-io";
import { libererIntentionsApresRejet } from "@/server/content-gen/porte-qualite-contexte-reel-io";
import {
  compterPubliesAujourdhuiBrut,
  lirePlafondSecuriteJour,
} from "@/server/content-gen/porte-qualite-point-final-io";
import { financementPublicAutoriseAujourdhui } from "@/server/content-gen/quality/doctrine-check";
import { exigeRelectureHumaine } from "@/server/content-gen/quality/relecture-journee-ia";
import { relectureExigeeParOrigine } from "@/server/content-gen/quality/relecture-obligatoire";
import { publicationSansPreuveFactCheck } from "@/server/content-gen/fact-check/fact-check-claude-drapeau";
import * as Sentry from "@sentry/nextjs";

import { Queue } from "bullmq";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type { ReviewStatus } from "../../../../prisma/generated/client";
import { logActivity } from "@/server/content-gen/shared/activity-log";
// Fix 2026-08-15 (audit e2e) — options par défaut partagées : sans elles, les
// files ad-hoc créées ici héritaient du défaut BullMQ (1 seule tentative).
import { CONTENT_GEN_JOB_OPTIONS } from "@/server/content-gen/queue/job-options";
// Fix 2026-08-15 (audit e2e, E4) — motif anti-zombie : jamais d'`add` sur une
// clé squattée par un job terminé, jamais de `remove` sur un job en vol.
import { resolveReenqueueAction } from "@/server/content-gen/queue/reenqueue-policy";
// Audit UX 2026-08-01 — colonne « Titre » sur la file de relecture (même
// source que la liste des jobs, cf. docblock `extractJobTitle`).
import { extractJobTitle } from "@/server/content-gen/shared/admin-labels";
import {
  annulerApprobationNonEnfilee,
  enqueuePublish,
  ERREUR_PUBLICATION_NON_ENFILEE,
  estErreurRedisIndisponible,
} from "@/server/content-gen/publication/enfiler-publication";
import { empreinteDuVerdict, empreinteSortie } from "@/server/content-gen/porte-qualite/empreinte";
import {
  ajouterVersion,
  creerVersion,
  lireVersions,
  type ColonnesVersion,
} from "@/server/content-gen/correction/versions";
import { peutEcrire } from "@/server/auth/habilitations";
import {
  MESSAGE_MOTIF_FORCAGE,
  SchemaMotifForcage,
  faitsContredits,
  messageFaitsContredits,
  notesApprobationForcee,
} from "@/server/content-gen/approbation-forcee";
import { refusFaitDementi } from "@/server/content-gen/faits-dementis";
import { notesDerogation } from "@/server/content-gen/publication/derogation-totale";
import { listerProblemesDesFiches } from "@/server/content-gen/publication/problemes-fiches";
import { MESSAGE_QUARANTAINE } from "@/server/content-gen/publication/motifs-retenue";
import { marqueRelectureObligatoire } from "@/server/content-gen/quality/marque-relecture";
import { formuleRefuseeEstBloquante } from "@/server/content-gen/brand/formules-refusees";
import { requireAdmin } from "./_auth";
import { MESSAGE_FICHE_DEJA_TRAITEE } from "./review-errors";

// Sprint Final P1-3 — Zod runtime validation des inputs Server Actions.
const ReviewIdSchema = z.string().min(1).max(64);
const ReviewStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
  "needs_edits",
  "promoted_t1",
]);
const ReviewNotesOptionalSchema = z.string().max(5000).optional();
const ReviewNotesRequiredSchema = z.string().min(1).max(5000);
const ReviewPageSchema = z.number().int().min(1).max(100_000);
const ScoreSchema = z.number().min(0).max(100);
const LimitSchema = z.number().int().min(1).max(500);

const UUID_JOURNAL = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function adminBase(): string {
  return `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/review-queue`;
}

// Fix 2026-08-15 (audit e2e, E4) — file de la boucle qualité. `requestEdits`
// posait le statut `quality_improving` sans JAMAIS rien enfiler ici (le seul
// producteur était le gen-worker) : chaque « Demander des modifications »
// strandait donc le job à vie. Même motif lazy-singleton que ci-dessus.
let improverQueue: Queue | null = null;
function getImproverQueue(): Queue | null {
  if (improverQueue) return improverQueue;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return null;
  improverQueue = new Queue("content-quality-improver", {
    connection: { url: redisUrl },
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  return improverQueue;
}

export interface ReviewRow {
  readonly id: string;
  readonly jobId: string;
  readonly status: ReviewStatus;
  readonly reviewedBy: string | null;
  readonly reviewNotes: string | null;
  readonly reviewedAt: Date | null;
  readonly promotedToTier1At: Date | null;
  readonly createdAt: Date;
  readonly jobContentType: string;
  readonly jobAnchorVille: string | null;
  readonly jobQualityScore: number | null;
  readonly jobSeoScore: number | null;
  /** Titre du contenu (extrait de `job.outputJsonRaw.title`) — audit UX 2026-08-01. */
  readonly jobTitle: string | null;
}

/**
 * Pagine la review queue (Fix P2-2 audit opérationnel 2026-05-14).
 *
 * `take=200` historique limitait l'overview. On garde le default mais avec
 * skip/total pour permettre une pagination côté UI. Sans param `page`,
 * comportement identique à V1 (premiers 200).
 */
export interface ListReviewResult {
  readonly rows: ReadonlyArray<ReviewRow>;
  readonly total: number;
  readonly page: number;
  readonly totalPages: number;
}

const REVIEW_PAGE_SIZE = 50;

export async function listReviewPaginated(
  status?: ReviewStatus,
  page: number = 1,
): Promise<ListReviewResult> {
  // Fix 2026-08-15 (audit e2e, E5) — "use server" fait de chaque export un
  // endpoint POST public : sans garde, la file de relecture (contenus non
  // publiés inclus) était lisible par un appelant non authentifié.
  await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  if (status !== undefined) ReviewStatusSchema.parse(status);
  ReviewPageSchema.parse(page);
  const where = status ? { status } : {};
  const p = Math.max(1, page);
  const [total, rows] = await Promise.all([
    prisma.reviewQueue.count({ where }),
    prisma.reviewQueue.findMany({
      where,
      include: { job: true },
      orderBy: { createdAt: "desc" },
      skip: (p - 1) * REVIEW_PAGE_SIZE,
      take: REVIEW_PAGE_SIZE,
    }),
  ]);
  return {
    total,
    page: p,
    totalPages: Math.max(1, Math.ceil(total / REVIEW_PAGE_SIZE)),
    rows: rows.map((r) => ({
      id: r.id,
      jobId: r.jobId,
      status: r.status,
      reviewedBy: r.reviewedBy,
      reviewNotes: r.reviewNotes,
      reviewedAt: r.reviewedAt,
      promotedToTier1At: r.promotedToTier1At,
      createdAt: r.createdAt,
      jobContentType: r.job.contentType,
      jobAnchorVille: r.job.anchorVilleSlug,
      jobQualityScore: r.job.qualityScore,
      jobSeoScore: r.job.seoScore,
      jobTitle: extractJobTitle(r.job.outputJsonRaw),
    })),
  };
}

export async function listReview(status?: ReviewStatus): Promise<ReadonlyArray<ReviewRow>> {
  // Fix 2026-08-15 (audit e2e, E5) — endpoint POST public sans garde sinon.
  await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  if (status !== undefined) ReviewStatusSchema.parse(status);
  const where = status ? { status } : {};
  const rows = await prisma.reviewQueue.findMany({
    where,
    include: { job: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return rows.map((r) => ({
    id: r.id,
    jobId: r.jobId,
    status: r.status,
    reviewedBy: r.reviewedBy,
    reviewNotes: r.reviewNotes,
    reviewedAt: r.reviewedAt,
    promotedToTier1At: r.promotedToTier1At,
    createdAt: r.createdAt,
    jobContentType: r.job.contentType,
    jobAnchorVille: r.job.anchorVilleSlug,
    jobQualityScore: r.job.qualityScore,
    jobSeoScore: r.job.seoScore,
    jobTitle: extractJobTitle(r.job.outputJsonRaw),
  }));
}

// `ReviewAlreadyTransitionedError` déplacée dans `./review-errors.ts` car
// Next.js 16+ interdit l'export de symboles non-async dans "use server".

async function readReviewStatus(id: string): Promise<ReviewStatus | undefined> {
  const row = await prisma.reviewQueue.findUnique({
    where: { id },
    select: { status: true },
  });
  return row?.status;
}

/** Statuts d'un job que « Demander des modifications » ne doit jamais faire passer en boucle qualité. */
const STATUTS_JOB_NON_REPRENABLES = [
  "queued",
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
  "quality_improving",
  "publishing",
  "published",
] as const;

/**
 * Statuts d'un job dont le texte est en cours de (ré)écriture : la fiche, restée `pending` avec
 * l'ANCIEN texte, ne doit pas être approuvée (le nouveau texte partirait sans avoir été lu).
 */
const STATUTS_JOB_EN_REECRITURE = [
  "queued",
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
  "quality_improving",
] as const;

/** Statuts qu'aucune approbation SANS dérogation ne franchit (rejoués dans la requête atomique). */
const STATUTS_JOB_NON_APPROUVABLES = [
  ...STATUTS_JOB_EN_REECRITURE,
  "quarantined_critical",
] as const;

const MESSAGE_REECRITURE_EN_COURS =
  "Ce texte est en cours de réécriture : attendez qu'il soit terminé, puis relisez-le.";

/**
 * Prix Axion, promesse de financement (texte et adresse publiée) et texte caché, jugés sur le texte ACTUEL : aucune approbation
 * ne les franchit. Fiche ou job absent : les autres gardes répondent (« introuvable », « déjà traitée »).
 */
function refusDuTexte(job: JobAPublier | null | undefined): string | null {
  return job ? refusDePublication(job) : null;
}

/** Texte relu DANS la transaction, après le verrou de fiche : refus = tout est annulé. */
async function exigerTextePublieable(
  tx: Pick<typeof prisma, "reviewQueue">,
  id: string,
  empreinteTexteVu?: string,
): Promise<void> {
  const frais = await tx.reviewQueue.findUnique({
    where: { id },
    select: {
      job: { select: { id: true, contentType: true, inputPayload: true, outputJsonRaw: true } },
    },
  });
  const refus =
    (empreinteTexteVu === undefined
      ? null
      : refusTexteChange(empreinteTexteVu, frais?.job?.outputJsonRaw)) ?? refusDuTexte(frais?.job);
  if (refus) throw new RefusApresVerrou(refus);
}

const MOTIF_LOT_RELECTURE =
  "Relecture humaine obligatoire : cet article n'est jamais approuvé en lot. Relisez-le et approuvez-le un par un.";

/**
 * Note d'aide d'une fiche restée en attente : le motif s'AJOUTE à la note existante, une seule fois.
 * Sa perte ne change pas la décision.
 */
async function ajouterNoteFiche(
  fiche: { id: string; reviewNotes?: string | null },
  motif: string,
): Promise<void> {
  const ancienne = fiche.reviewNotes ?? "";
  const ajout = motif.slice(0, 1000);
  if (ancienne.includes(ajout)) return;
  try {
    await prisma.reviewQueue.updateMany({
      where: { id: fiche.id, status: "pending" },
      data: { reviewNotes: ancienne ? `${ancienne}\n${ajout}` : ajout },
    });
  } catch {
    // Note d'aide seulement : la ligne reste en attente.
  }
}

/** Une seule lecture de la fiche : réécriture en cours, et refus du texte actuel. */
async function lireRefusFiche(
  id: string,
): Promise<{ reecriture: string | null; texte: string | null }> {
  const fiche = await prisma.reviewQueue.findUnique({
    where: { id },
    select: {
      job: {
        select: {
          id: true,
          status: true,
          contentType: true,
          inputPayload: true,
          outputJsonRaw: true,
        },
      },
    },
  });
  const statut = fiche?.job?.status;
  const reecriture =
    statut === "quarantined_critical"
      ? MESSAGE_QUARANTAINE
      : typeof statut === "string" &&
          (STATUTS_JOB_EN_REECRITURE as ReadonlyArray<string>).includes(statut)
        ? MESSAGE_REECRITURE_EN_COURS
        : null;
  return { reecriture, texte: refusDuTexte(fiche?.job) };
}

/**
 * Message à renvoyer (jamais levé) si le job de la fiche réécrit son texte, ou s'il est en
 * quarantaine (rejet du juge) hors « Publier quand même », sinon `null`.
 */
async function refusReecriture(id: string, sousDerogation = false): Promise<string | null> {
  const fiche = await prisma.reviewQueue.findUnique({
    where: { id },
    select: { job: { select: { status: true } } },
  });
  const statut = fiche?.job?.status;
  if (statut === "quarantined_critical" && !sousDerogation) return MESSAGE_QUARANTAINE;
  return typeof statut === "string" &&
    (STATUTS_JOB_EN_REECRITURE as ReadonlyArray<string>).includes(statut)
    ? MESSAGE_REECRITURE_EN_COURS
    : null;
}

const MESSAGE_JOB_DEJA_REPRIS =
  "Cette génération a été relancée ou publiée entre-temps : la demande n'a pas été envoyée. Rien n'a été modifié.";

const MESSAGE_VERSION_NON_CHOISIE =
  "Aucune version n'a été choisie (ou le choix est illisible) : rechargez la page et choisissez-en une. Rien n'a été modifié.";
const MESSAGE_VERSION_CHANGEE =
  "La liste des versions a changé depuis l'affichage : la version choisie n'est plus à cette place. Rechargez la page. Rien n'a été modifié.";
const MESSAGE_VERSION_INCOMPLETE =
  "Cette version n'a pas de titre ou de corps : elle ne peut pas être remise. Rien n'a été modifié.";
const MESSAGE_VERSION_SANS_NOTE =
  "Cette version n'a pas de note qualité : elle ne peut pas être remise (l'approbation en accepterait une note vide). Rien n'a été modifié.";
const MESSAGE_TEXTE_CHANGE =
  "Le texte a changé depuis l'affichage de cette page : rechargez la page et relisez avant d'approuver. Rien n'est publié.";

/**
 * Levée DANS une transaction d'approbation, APRÈS la prise du verrou de fiche (l'`updateMany`
 * conditionnel sur `reviewQueue`) : annule l'approbation déjà écrite dans la transaction, puis
 * remonte comme refus lisible (Next masque le texte d'une erreur levée par une Server Action).
 */
class RefusApresVerrou extends Error {}

/**
 * Refus si l'empreinte du texte VU à l'écran (facultative) diffère de celle de la sortie actuelle.
 * Sans empreinte : `null` (comportement d'avant). Calcul serveur, sur les seuls champs de texte
 * (`empreinteSortie`) : un champ volatil (retour du juge, versions, dates) ne la fait pas bouger.
 */
function empreinteMalFormee(vue: string | undefined): boolean {
  return vue !== undefined && (typeof vue !== "string" || !/^[0-9a-f]{64}$/.test(vue));
}

function refusTexteChange(vue: string | undefined, sortie: unknown): string | null {
  if (vue === undefined) return null;
  if (typeof vue !== "string" || !/^[0-9a-f]{64}$/.test(vue)) return MESSAGE_TEXTE_CHANGE;
  return empreinteSortie(sortie) === vue ? null : MESSAGE_TEXTE_CHANGE;
}

/** Levée DANS la transaction pour annuler aussi la modification de la fiche. */
class JobDejaRepris extends Error {}

/** Refus RENVOYÉ (Next masque le texte d'une erreur levée) : la fiche a déjà reçu une décision. */
function ficheDejaTraitee(): { ok: false; message: string } {
  return { ok: false, message: MESSAGE_FICHE_DEJA_TRAITEE };
}

/** Erreurs déjà envoyées à Sentry : l'appelant qui les rattrape ne les renvoie pas une seconde fois. */
const dejaSignalees = new WeakSet<object>();
function signalerUneFois(
  e: unknown,
  contexte: Parameters<typeof Sentry.captureException>[1],
): void {
  if (typeof e === "object" && e !== null) {
    if (dejaSignalees.has(e)) return;
    dejaSignalees.add(e);
  }
  Sentry.captureException(e, contexte);
}

/**
 * Envoi raté après approbation : remet la fiche en attente (gardé sur reviewedAt), signale les
 * DEUX erreurs si la compensation échoue elle-même, et lève toujours `publication_non_enfilee`.
 * `apresCompensation` ne s'exécute que si la fiche est bien revenue en attente.
 */
async function annulerEtSignaler(
  e: unknown,
  p: {
    id: string;
    userId: string;
    reviewedAt: Date;
    action: string;
    apresCompensation?: () => Promise<void>;
  },
): Promise<never> {
  try {
    const compensee = await annulerApprobationNonEnfilee(prisma, {
      id: p.id,
      userId: p.userId,
      reviewedAt: p.reviewedAt,
    });
    if (compensee && p.apresCompensation) await p.apresCompensation();
  } catch (e2) {
    Sentry.captureException(e2, {
      tags: { area: "content-gen", action: `${p.action}.compensation` },
      extra: { reviewQueueId: p.id },
    });
  }
  signalerUneFois(e, { tags: { area: "content-gen", action: p.action } });
  const levee = new Error(ERREUR_PUBLICATION_NON_ENFILEE, { cause: e });
  // Déjà signalée ci-dessus (cause comprise) : les `catch` englobants ne la renvoient pas.
  dejaSignalees.add(levee);
  throw levee;
}

/**
 * Refus de l'approbation ordinaire et de la promotion quand la note qualité est SOUS le seuil minimum
 * de la boucle (réglage `quality_loop`, défaut partagé avec le worker). Réglage illisible : défaut
 * partagé (jamais d'ouverture silencieuse plus large). Note inconnue : pas de refus (rien à comparer).
 * Renvoie le message à montrer, ou `null`.
 */
async function lireSeuilBoucle(): Promise<number> {
  const reglage = await readContentGenConfigDirect<unknown>("quality_loop", {}).catch(() => ({}));
  return seuilMinDepuisReglage(reglage);
}

async function refusSousSeuil(id: string): Promise<string | null> {
  const fiche = await prisma.reviewQueue.findUnique({
    where: { id },
    select: { job: { select: { qualityScore: true } } },
  });
  const score = fiche?.job?.qualityScore;
  if (typeof score !== "number") return null;
  const seuil = await lireSeuilBoucle();
  return score < seuil ? messageSousSeuil(score, seuil) : null;
}

export async function approveReview(
  id: string,
  notes?: string,
  empreinteTexteVu?: string,
): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  ReviewIdSchema.parse(id);
  ReviewNotesOptionalSchema.parse(notes);
  const sousSeuil = await refusSousSeuil(id);
  if (sousSeuil) return { ok: false, message: sousSeuil };
  const { reecriture: enReecriture, texte: nonForcable } = await lireRefusFiche(id);
  if (enReecriture) return { ok: false, message: enReecriture };
  const dementi = await refusFaitDementi(prisma, id);
  if (dementi) return { ok: false, message: dementi };
  if (nonForcable) return { ok: false, message: nonForcable };
  // Porte qualité jouée à blanc : une approbation que le worker retiendrait d'avance est refusée ici.
  const porte = await porteABlancPourFiche(id);
  if (porte.retenue) return { ok: false, message: porte.message };
  const seuilBoucle = await lireSeuilBoucle();
  // P1-C fix audit 2026-05-15 — `updateMany` atomique avec status='pending'
  // évite l'override d'une review déjà-approuvée par un autre admin (race).
  try {
    const reviewedAt = new Date();
    const ecrire = (c: Pick<typeof prisma, "reviewQueue">) =>
      c.reviewQueue.updateMany({
        // Le seuil est rejoué dans la requête atomique : une note qui baisse entre la lecture et
        // l'écriture ne passe pas. Note inconnue (null) : pas de refus, comme `refusSousSeuil`.
        where: {
          id,
          status: "pending",
          job: {
            status: { notIn: [...STATUTS_JOB_NON_APPROUVABLES] },
            OR: [{ qualityScore: null }, { qualityScore: { gte: seuilBoucle } }],
          },
        },
        data: {
          status: "approved",
          reviewedBy: session.userId,
          reviewNotes: notes ?? null,
          reviewedAt,
        },
      });
    let result: { count: number };
    if (empreinteMalFormee(empreinteTexteVu)) return { ok: false, message: MESSAGE_TEXTE_CHANGE };
    // Verrou d'abord (`updateMany` conditionnel), texte relu ENSUITE dans la même transaction :
    // celui qui part en publication est celui qu'on vient de juger (et que la page montrait).
    try {
      result = await prisma.$transaction(async (tx) => {
        const res = await ecrire(tx);
        if (res.count > 0) await exigerTextePublieable(tx, id, empreinteTexteVu);
        return res;
      });
    } catch (e) {
      if (e instanceof RefusApresVerrou) return { ok: false, message: e.message };
      throw e;
    }
    if (result.count === 0) {
      // Fiche encore en attente = c'est la note qui a changé : refus lisible, pas une « transition ».
      const apres = await refusSousSeuil(id);
      if (apres && (await readReviewStatus(id)) === "pending") return { ok: false, message: apres };
      const reecrit = await refusReecriture(id);
      if (reecrit && (await readReviewStatus(id)) === "pending") {
        return { ok: false, message: reecrit };
      }
      return ficheDejaTraitee();
    }
    // 2026-06-16 (décision Will « tout contenu publié doit être indexé ») —
    // l'approbation manuelle publie en tier-1 INDEXABLE (sitemap + IndexNow),
    // pas en tier-2 noindex. L'approbation humaine vaut feu vert d'indexation.
    try {
      await enqueuePublish(id, true);
    } catch (e) {
      // Pas de fiche « approuvée » sans publication : on la remet en attente (si intacte).
      await annulerEtSignaler(e, {
        id,
        userId: session.userId,
        reviewedAt,
        action: "approveReview.enqueue",
      });
    }
    await logActivity({
      session,
      action: "content-gen.review.approve",
      targetType: "ReviewQueue",
      targetId: id,
      changes: { transition: "pending→approved", notes: notes ?? null },
    });
    revalidatePath(adminBase());
    return { ok: true };
  } catch (e) {
    signalerUneFois(e, { tags: { area: "content-gen", action: "approveReview" } });
    throw e;
  }
}

/** Retire de la sortie du job la marque posée par une approbation annulée. Vrai si elle a été retirée. */
async function retirerMarqueDerogation(
  jobId: string,
  marque: { par: string; le: string },
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const frais = await tx.contentGenJob.findUnique({
      where: { id: jobId },
      select: { outputJsonRaw: true },
    });
    const sans = retirerDerogation(frais?.outputJsonRaw, marque);
    if (!sans) return false;
    await tx.contentGenJob.update({ where: { id: jobId }, data: { outputJsonRaw: sans as never } });
    return true;
  });
}

/**
 * « Publier malgré les réserves » (décision de Will, 2026-12-06). Réservé au super_admin, avec un motif
 * écrit, et SEULEMENT si la vérification des faits a rendu « avec réserve » (0 affirmation contredite,
 * au moins une non vérifiée). Jamais si une affirmation est contredite, si la vérification n'a pas eu lieu
 * ou si le texte porte un interdit de publication.
 *
 * Le marqueur `derogationReserves` est écrit dans la sortie du job (JSON existant, aucune migration) en
 * même temps que l'approbation ; la preuve `factCheckClaudePasse` n'est JAMAIS posée. Le worker de
 * publication rejoue TOUTES les autres gardes (coupe-circuit, plafond du jour, porte
 * qualité et ses contrôles écrits) : cette action ne publie rien elle-même. La mention IA de l'article
 * publié n'est pas concernée.
 */
export async function approveReviewMalgreReserves(
  id: string,
  motif: string,
  empreinteReservesVue: string,
  empreinteTexteVu?: string,
): Promise<ResultatAction> {
  const session = await requireAdmin();
  if (session.role !== "super_admin") throw new Error("forbidden : réservé au super_admin");
  ReviewIdSchema.parse(id);
  // Même refus que `approveReview` : « malgré les réserves » ne contourne jamais le seuil de note.
  const sousSeuil = await refusSousSeuil(id);
  if (sousSeuil) return { ok: false, message: sousSeuil };
  const seuilBoucle = await lireSeuilBoucle();
  if (typeof empreinteReservesVue !== "string" || !/^[0-9a-f]{64}$/.test(empreinteReservesVue)) {
    return { ok: false, message: "Réserves non confirmées à l'écran : rechargez la page." };
  }
  if (typeof motif !== "string" || motif.length > MOTIF_MAX_CARACTERES * 2) {
    throw new Error("motif invalide");
  }
  try {
    if (!process.env.REDIS_URL) {
      return {
        ok: false,
        message:
          "File de publication injoignable (REDIS_URL absent) : rien n'est approuvé, la fiche resterait approuvée sans publication.",
      };
    }
    const review = await prisma.reviewQueue.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        job: { select: { id: true, contentType: true, inputPayload: true, outputJsonRaw: true } },
      },
    });
    if (!review) throw new Error("review_not_found");
    if (review.status !== "pending") return ficheDejaTraitee();
    const enReecriture = await refusReecriture(id);
    if (enReecriture) return { ok: false, message: enReecriture };
    const dementi = await refusFaitDementi(prisma, id);
    if (dementi) return { ok: false, message: dementi };
    const nonForcable = refusDuTexte(review.job);
    if (nonForcable) return { ok: false, message: nonForcable };
    // Le worker rejoue la porte même après une dérogation : refus ici, avant toute écriture.
    const porte = await porteABlancPourFiche(id);
    if (porte.retenue) return { ok: false, message: porte.message };
    const maintenant = new Date();
    // Tout est relu et décidé DANS la transaction, sur la sortie fraîche du job : une vérification
    // terminée entre l'affichage et l'envoi annule la demande, et seule la clé du marqueur est ajoutée.
    if (empreinteMalFormee(empreinteTexteVu)) return { ok: false, message: MESSAGE_TEXTE_CHANGE };
    // Verrou de fiche D'ABORD (`updateMany` conditionnel), puis le texte frais est relu et tous les
    // refus sont levés (`RefusApresVerrou`) : la transaction entière est alors annulée.
    let issue: DerogationReserves | null;
    try {
      issue = await prisma.$transaction(async (tx) => {
        const res = await tx.reviewQueue.updateMany({
          where: {
            id,
            status: "pending",
            job: {
              status: { notIn: [...STATUTS_JOB_NON_APPROUVABLES] },
              OR: [{ qualityScore: null }, { qualityScore: { gte: seuilBoucle } }],
            },
          },
          data: {
            status: "approved",
            reviewedBy: session.userId,
            reviewNotes: null,
            reviewedAt: maintenant,
          },
        });
        if (res.count === 0) return null;
        const frais = await tx.contentGenJob.findUnique({
          where: { id: review.job.id },
          select: { contentType: true, outputJsonRaw: true },
        });
        const sortie = frais?.outputJsonRaw;
        const texteChange = refusTexteChange(empreinteTexteVu, sortie);
        if (texteChange) throw new RefusApresVerrou(texteChange);
        const contredits = faitsContredits(sortie);
        if (contredits.length > 0) {
          throw new RefusApresVerrou(messageFaitsContredits(contredits));
        }
        const d = demanderDerogation({
          sortie,
          role: session.role,
          userId: session.userId,
          email: session.email,
          motif,
          maintenant,
          empreinteReservesVue,
        });
        if (!d.ok) throw new RefusApresVerrou(d.raison);
        // Interdit de publication : refus d'emblée (le worker le rejoue de toute façon).
        const fautes = controlerSurfacePublication(sortie as Record<string, unknown>, {
          actualite: (frais?.contentType ?? review.job.contentType) === "blog_from_rss",
          financementPublicAutorise: financementPublicAutoriseAujourdhui(),
        });
        if (fautes.length > 0) {
          throw new RefusApresVerrou(
            `Interdit de publication dans le texte (${resumerViolations(fautes)}) : la dérogation ne s'applique pas.`,
          );
        }
        await tx.reviewQueue.updateMany({
          where: { id },
          data: { reviewNotes: resumeDerogation(d.derogation).slice(0, 5000) },
        });
        await tx.contentGenJob.update({
          where: { id: review.job.id },
          data: { outputJsonRaw: d.sortie as never },
        });
        return d.derogation;
      });
    } catch (e) {
      if (e instanceof RefusApresVerrou) return { ok: false, message: e.message };
      throw e;
    }
    if (!issue) return ficheDejaTraitee();
    const derogation = issue;
    try {
      await enqueuePublish(id, true);
    } catch (e) {
      await annulerEtSignaler(e, {
        id,
        userId: session.userId,
        reviewedAt: maintenant,
        action: "approveReviewMalgreReserves.enqueue",
        // La fiche est revenue en attente : la marque de dérogation ne doit pas y survivre, sinon une
        // approbation ordinaire de la même personne, sur le même texte, la ferait honorer par le worker.
        apresCompensation: async () => {
          const retire = await retirerMarqueDerogation(review.job.id, {
            par: derogation.par,
            le: derogation.le,
          });
          await logActivity({
            session,
            action: "content-gen.review.approve-malgre-reserves.annule",
            targetType: "ReviewQueue",
            targetId: UUID_JOURNAL.test(id) ? id : null,
            changes: {
              reviewId: id,
              jobId: review.job.id,
              raison: ERREUR_PUBLICATION_NON_ENFILEE,
              marqueRetiree: retire,
              userId: session.userId,
              le: new Date().toISOString(),
            },
          });
        },
      });
    }
    await logActivity({
      session,
      action: "content-gen.review.approve-malgre-reserves",
      targetType: "ReviewQueue",
      // `target_id` est un @db.Uuid et la fiche porte un cuid : un cuid ferait lever l'écriture (avalée).
      targetId: UUID_JOURNAL.test(id) ? id : null,
      changes: {
        transition: "pending→approved",
        reviewId: id,
        jobId: review.job.id,
        motif: derogation.motif,
        phrasesNonVerifiees: derogation.phrases,
        nonVerifiees: derogation.nonVerifiees,
        userId: session.userId,
        email: session.email,
        le: maintenant.toISOString(),
      },
    });
    revalidatePath(adminBase());
    return { ok: true };
  } catch (e) {
    signalerUneFois(e, {
      tags: { area: "content-gen", action: "approveReviewMalgreReserves" },
    });
    throw e;
  }
}

/**
 * « Publier malgré le score » (décision de Will, 2026-12-17). Réservé au super_admin, UN article à la
 * fois (aucune version en masse), avec un motif écrit (20 caractères au moins) et une confirmation.
 * Seulement si la note qualité est sous le seuil minimum de la boucle. Refus absolus (B01 doctrine,
 * B03 faits canoniques et prix, B14 auteur et dates, B15 texte caché, interdits de publication,
 * vérification des faits non réussie) et plafond du jour : voir `forcage-sous-seuil.ts`. Même file de
 * publication que l'approbation ordinaire : le worker rejoue TOUTES les gardes. La trace (qui, quand,
 * note, motif) est dans le journal d'activité ET dans la sortie du job (JSON existant, aucune migration).
 */
export async function approveReviewMalgreScore(
  id: string,
  motif: string,
  confirme: boolean,
  empreinteTexteVu?: string,
): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Refus RENVOYÉS (et non levés) : Next masque le texte d'une erreur levée par une Server Action.
  if (session.role !== "super_admin") {
    return { ok: false, message: "Réservé au rôle super_admin." };
  }
  ReviewIdSchema.parse(id);
  if (typeof motif !== "string" || motif.length > MOTIF_MAX_FORCAGE * 2) {
    return { ok: false, message: "Motif invalide." };
  }
  try {
    if (!process.env.REDIS_URL) {
      return {
        ok: false,
        message:
          "File de publication injoignable (REDIS_URL absent) : rien n'est approuvé, la fiche resterait approuvée sans publication.",
      };
    }
    const review = await prisma.reviewQueue.findUnique({
      where: { id },
      select: { id: true, status: true, job: { select: { id: true } } },
    });
    if (!review) throw new Error("review_not_found");
    if (review.status !== "pending") return ficheDejaTraitee();
    const { reecriture: enReecriture, texte: nonForcable } = await lireRefusFiche(id);
    if (enReecriture) return { ok: false, message: enReecriture };
    const dementi = await refusFaitDementi(prisma, id);
    if (dementi) return { ok: false, message: dementi };
    if (nonForcable) return { ok: false, message: nonForcable };
    // Le worker rejoue la porte même après un forçage de la note : refus ici, avant toute écriture.
    const porte = await porteABlancPourFiche(id);
    if (porte.retenue) return { ok: false, message: porte.message };

    // Lectures hors transaction (réglages, dernier verdict de la porte, plafond du jour). Illisible = refus.
    let seuilMin: number;
    try {
      const reglage = await readContentGenConfigDirect<{ minScoreThreshold?: unknown }>(
        "quality_loop",
        {},
      );
      seuilMin = seuilMinDepuisReglage(reglage);
    } catch {
      return {
        ok: false,
        message: "Réglage de la boucle qualité illisible : seuil inconnu, rien n'est approuvé.",
      };
    }
    const verdict = await prisma.contentQualityVerdict.findFirst({
      where: { jobId: review.job.id },
      orderBy: { createdAt: "desc" },
      select: { criteres: true, createdAt: true },
    });
    let plafond: { plafond: number; publies: number } | null = null;
    try {
      plafond = {
        plafond: await lirePlafondSecuriteJour(),
        publies: await compterPubliesAujourdhuiBrut(),
      };
    } catch {
      plafond = null;
    }
    const maintenant = new Date();
    if (empreinteMalFormee(empreinteTexteVu)) return { ok: false, message: MESSAGE_TEXTE_CHANGE };
    // Verrou de fiche D'ABORD, puis texte frais relu ; tout refus lève `RefusApresVerrou` et annule la transaction.
    let issue: ForcageSousSeuil | null;
    try {
      issue = await prisma.$transaction(async (tx) => {
        const res = await tx.reviewQueue.updateMany({
          where: {
            id,
            status: "pending",
            job: { status: { notIn: [...STATUTS_JOB_NON_APPROUVABLES] } },
          },
          data: {
            status: "approved",
            reviewedBy: session.userId,
            reviewNotes: null,
            reviewedAt: maintenant,
          },
        });
        if (res.count === 0) return null;
        const frais = await tx.contentGenJob.findUnique({
          where: { id: review.job.id },
          select: {
            contentType: true,
            outputJsonRaw: true,
            qualityScore: true,
            doctrineCheckPassed: true,
          },
        });
        const sortie = frais?.outputJsonRaw;
        const texteChange = refusTexteChange(empreinteTexteVu, sortie);
        if (texteChange) throw new RefusApresVerrou(texteChange);
        const contredits = faitsContredits(sortie);
        if (contredits.length > 0) {
          throw new RefusApresVerrou(messageFaitsContredits(contredits));
        }
        const contentType = frais?.contentType ?? "";
        const fautes =
          sortie && typeof sortie === "object"
            ? controlerSurfacePublication(sortie as Record<string, unknown>, {
                actualite: contentType === "blog_from_rss",
                financementPublicAutorise: financementPublicAutoriseAujourdhui(),
              })
            : [];
        const d = evaluerForcageSousSeuil({
          role: session.role,
          userId: session.userId,
          email: session.email,
          motif,
          confirme: confirme === true,
          maintenant,
          contentType,
          score: frais?.qualityScore ?? null,
          seuilMin,
          sortie,
          doctrineCheckPassed: frais?.doctrineCheckPassed ?? null,
          fautesSurface: sortie && typeof sortie === "object" ? fautes.length : 1,
          criteresPorte: verdict ? verdict.criteres : null,
          // Fraîcheur par empreinte du texte (titre + corps) relu dans cette transaction, jamais par
          // `updatedAt` : le worker d'amélioration réécrit le job sans toucher au texte.
          empreinteVerdict: empreinteDuVerdict(verdict ? verdict.criteres : null),
          empreinteActuelle: empreinteSortie(sortie),
          plafond,
        });
        if (!d.ok) throw new RefusApresVerrou(d.raison);
        await tx.reviewQueue.updateMany({
          where: { id },
          data: { reviewNotes: resumeForcage(d.forcage).slice(0, 5000) },
        });
        await tx.contentGenJob.update({
          where: { id: review.job.id },
          data: { outputJsonRaw: d.sortie as never },
        });
        return d.forcage;
      });
    } catch (e) {
      if (e instanceof RefusApresVerrou) return { ok: false, message: e.message };
      throw e;
    }
    if (!issue) return ficheDejaTraitee();
    const forcage = issue;
    try {
      await enqueuePublish(id, true);
    } catch (e) {
      await annulerEtSignaler(e, {
        id,
        userId: session.userId,
        reviewedAt: maintenant,
        action: "approveReviewMalgreScore.enqueue",
        // Fiche revenue en attente : la marque ne doit pas survivre (elle ne vaut pas autorisation,
        // mais elle ne doit pas dire « forcé » d'un article qui ne l'est pas).
        apresCompensation: async () => {
          await prisma.$transaction(async (tx) => {
            const frais = await tx.contentGenJob.findUnique({
              where: { id: review.job.id },
              select: { outputJsonRaw: true },
            });
            const o = frais?.outputJsonRaw;
            if (!o || typeof o !== "object" || Array.isArray(o)) return;
            const { [CLE_FORCAGE_SOUS_SEUIL]: marque, ...reste } = o as Record<string, unknown>;
            const m = marque as { par?: unknown; le?: unknown } | undefined;
            if (m?.par !== forcage.par || m?.le !== forcage.le) return;
            await tx.contentGenJob.update({
              where: { id: review.job.id },
              data: { outputJsonRaw: reste as never },
            });
          });
          await logActivity({
            session,
            action: "content-gen.review.approve-malgre-score.annule",
            targetType: "ReviewQueue",
            targetId: UUID_JOURNAL.test(id) ? id : null,
            changes: {
              reviewId: id,
              jobId: review.job.id,
              raison: ERREUR_PUBLICATION_NON_ENFILEE,
              userId: session.userId,
              le: new Date().toISOString(),
            },
          });
        },
      });
    }
    await logActivity({
      session,
      action: "content-gen.review.approve-malgre-score",
      targetType: "ReviewQueue",
      targetId: UUID_JOURNAL.test(id) ? id : null,
      changes: {
        transition: "pending→approved",
        reviewId: id,
        jobId: review.job.id,
        score: forcage.score,
        seuilMin: forcage.seuilMin,
        motif: forcage.motif,
        userId: session.userId,
        email: session.email,
        le: maintenant.toISOString(),
      },
    });
    revalidatePath(adminBase());
    return { ok: true };
  } catch (e) {
    signalerUneFois(e, { tags: { area: "content-gen", action: "approveReviewMalgreScore" } });
    throw e;
  }
}

/**
 * Bulk approve reviews (P1-12 fix audit opérationnel 2026-05-14).
 *
 * § 12.1 master prompt v1.8 — "Bulk approve : score >= 75 (modifiable admin)".
 * Approuve toutes les reviews pending dont le qualityScore associé au job
 * dépasse `minScore` (défaut 75). Enqueue publish-worker en cascade pour
 * chacune.
 */
export async function bulkApproveReviews(
  minScore: number = 75,
  limit: number = LIMITE_APPROBATION_MASSE,
): Promise<{ approved: number; ecartesFaitDementi: number }> {
  const session = await requireAdmin();
  try {
    // Sprint Final P1-3 — Zod runtime validation (structurel) avant checks métier.
    ScoreSchema.parse(minScore);
    LimitSchema.parse(limit);
    if (minScore < 0 || minScore > 100) throw new Error("score_range");
    if (limit < 1 || limit > 500) throw new Error("limit_range");
    // Jamais sous le seuil minimum de la boucle : minScore=0 ne doit pas ouvrir l'approbation de masse.
    minScore = Math.max(minScore, await lireSeuilBoucle());
    // Approuver = marquer « relu par un humain » : jamais plus de 20 fiches par passage.
    limit = Math.min(limit, LIMITE_APPROBATION_MASSE);
    // Les contenus écartés (Journée IA, fact-check Claude absent) sont filtrés AVANT la limite :
    // sinon, au-delà de `limit` revues écartées, chaque lancement relirait les mêmes lignes.
    const candidates: Array<{
      id: string;
      reviewNotes?: string | null;
      job: { id: string; contentType: string; outputJsonRaw: unknown } | null;
    }> = [];
    let ecartees = 0;
    let ecartesFaitDementi = 0;
    for (let lot = 0; lot < 10 && candidates.length < limit; lot++) {
      const page = await prisma.reviewQueue.findMany({
        where: {
          status: "pending",
          job: {
            qualityScore: { gte: minScore },
            status: { notIn: [...STATUTS_JOB_NON_APPROUVABLES] },
          },
        },
        include: {
          job: {
            select: {
              id: true,
              contentType: true,
              outputJsonRaw: true,
              inputPayload: true,
              campaign: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: "asc" },
        skip: lot * limit,
        take: limit,
      });
      for (const r of page) {
        if (candidates.length >= limit) break;
        // PR 5 : jamais sans preuve de fact-check Claude (drapeau actif pour son type).
        // Offre « Journée IA » : jamais en groupe, quelle que soit la note.
        const ecarte =
          r.job &&
          (publicationSansPreuveFactCheck({
            contentType: r.job.contentType,
            output: r.job.outputJsonRaw,
            existingArticle: false,
            reviewedBy: null,
          }) ||
            // Plan 365 : jamais en lot, seule l'approbation unitaire lève la relecture (D1).
            relectureExigeeParOrigine(r.job.inputPayload) ||
            exigeRelectureHumaine({
              output: r.job.outputJsonRaw,
              inputPayload: r.job.inputPayload,
              campaignName: r.job.campaign?.name ?? null,
            }));
        // Relecture humaine obligatoire : jamais en lot, seule l'approbation unitaire la lève.
        if (marqueRelectureObligatoire(r.job?.outputJsonRaw)) {
          ecartees++;
          await ajouterNoteFiche(r, MOTIF_LOT_RELECTURE);
          continue;
        }
        // Fait démenti : jamais approuvé, motif écrit sur la ligne, compté à part.
        const dementi = ecarte ? null : await refusFaitDementi(prisma, r.id);
        if (dementi) {
          ecartesFaitDementi++;
          await ajouterNoteFiche(r, dementi);
          continue;
        }
        // Prix, financement, texte caché : jamais approuvés, motif écrit sur la ligne.
        const interdit = ecarte ? null : refusDuTexte(r.job);
        if (interdit) {
          ecartees++;
          await ajouterNoteFiche(r, interdit);
          continue;
        }
        // Porte qualité à blanc : une fiche que le worker retiendrait n'est jamais approuvée en masse.
        const porteMasse = ecarte ? null : await porteABlancPourFiche(r.id);
        if (ecarte || porteMasse?.retenue) {
          ecartees++;
          // Jamais de ligne écartée en silence : le motif de FOND se lit sur la ligne (liste et console).
          if (porteMasse?.retenue) {
            await ajouterNoteFiche(
              r,
              `Retenu par la porte qualité : ${porteMasse.message.replace(/^Retenue par la porte qualité : /, "")}`,
            );
          }
        } else candidates.push(r);
      }
      if (page.length < limit) break;
    }
    // Fix 2026-08-15 (audit e2e, E9) — isolation par item (motif déjà appliqué à
    // `retryAllFailed`) : avant, une exception à l'item k laissait la revue k
    // `approved` SANS job publish ET interrompait k+1..N. On isole chaque item,
    // on approuve de façon atomique (filtre `status: "pending"` — une revue déjà
    // transitionnée par un autre admin est simplement sautée), et on retourne le
    // compte RÉEL d'approbations, pas le nombre de candidats.
    let approved = 0;
    const failures: string[] = [];
    let redisHs = false;
    for (const [rang, r] of candidates.entries()) {
      try {
        const reviewedAt = new Date();
        const res = await prisma.$transaction(async (tx) => {
          const maj = await tx.reviewQueue.updateMany({
            where: {
              id: r.id,
              status: "pending",
              job: { status: { notIn: [...STATUTS_JOB_NON_APPROUVABLES] } },
            },
            data: {
              status: "approved",
              reviewedBy: session.userId,
              reviewNotes: `[bulk approve] score >= ${minScore}`,
              reviewedAt,
            },
          });
          if (maj.count > 0) await exigerTextePublieable(tx, r.id);
          return maj;
        });
        if (res.count === 0) continue; // déjà transitionnée entre-temps
        try {
          await enqueuePublish(r.id, true); // tout publié = indexé (tier-1), cf. approveReview
        } catch (e) {
          // Envoi raté : la fiche revient en attente (jamais « approuvée » sans publication).
          await annulerEtSignaler(e, {
            id: r.id,
            userId: session.userId,
            reviewedAt,
            action: "bulkApproveReviews.enqueue",
          });
        }
        approved++; // compté seulement une fois la publication enfilée
      } catch (e) {
        if (e instanceof RefusApresVerrou) {
          // Texte devenu interdit : rien n'est approuvé (transaction annulée), motif sur la ligne.
          ecartees++;
          await ajouterNoteFiche(r, e.message);
          continue;
        }
        // L'enqueue a échoué : la fiche est revenue en attente (compensation ci-dessus).
        failures.push(r.id);
        // Déjà signalée par `annulerEtSignaler` : pas de second envoi pour la même erreur.
        signalerUneFois(e, {
          tags: { area: "content-gen", action: "bulkApproveReviews.item" },
          extra: { reviewQueueId: r.id },
        });
        // Redis absent ou muet : insister coûterait 8 s par fiche. On s'arrête, le reste reste en attente.
        if (estErreurRedisIndisponible(e)) {
          redisHs = true;
          for (const reste of candidates.slice(rang + 1)) failures.push(reste.id);
          break;
        }
      }
    }
    if (failures.length > 0) {
      console.warn(
        `[review.bulkApprove] ${failures.length}/${candidates.length} items en échec : ${failures.join(", ")}`,
      );
    }
    await logActivity({
      session,
      action: "content-gen.review.bulk-approve",
      targetType: "ReviewQueue",
      changes: {
        minScore,
        count: approved,
        selected: candidates.length,
        failed: failures.length,
        arretRedis: redisHs,
        skippedForHumanReview: ecartees,
        skippedFaitDementi: ecartesFaitDementi,
      },
    });
    revalidatePath(adminBase());
    return { approved, ecartesFaitDementi };
  } catch (e) {
    signalerUneFois(e, { tags: { area: "content-gen", action: "bulkApproveReviews" } });
    throw e;
  }
}

/**
 * Bulk reject reviews (P1-12) — score <= maxScore (le score égal au maximum est rejeté).
 *
 * Tout se passe dans une transaction : la condition (en attente, score) est rejouée au moment de
 * l'écriture, une fiche approuvée entre-temps garde son statut et son job, on relit les fiches
 * réellement rejetées par CET appel et on n'annule QUE leurs jobs (comme `rejectReview`).
 * Le nombre renvoyé est le nombre réel de fiches rejetées.
 */
export async function bulkRejectReviews(
  maxScore: number = 50,
  limit: number = 100,
): Promise<{ rejected: number }> {
  const session = await requireAdmin();
  try {
    // Sprint Final P1-3 — Zod runtime validation (structurel) avant checks métier.
    ScoreSchema.parse(maxScore);
    LimitSchema.parse(limit);
    if (maxScore < 0 || maxScore > 100) throw new Error("score_range");
    if (limit < 1 || limit > 500) throw new Error("limit_range");
    const candidates = await prisma.reviewQueue.findMany({
      where: {
        status: "pending",
        job: { qualityScore: { lte: maxScore } },
      },
      take: limit,
      select: { id: true },
    });
    if (candidates.length === 0) return { rejected: 0 };
    const ids = candidates.map((c) => c.id);
    const reviewedAt = new Date();
    const { rejected, idsRejetes } = await prisma.$transaction(async (tx) => {
      const res = await tx.reviewQueue.updateMany({
        where: {
          id: { in: ids },
          status: "pending",
          job: { qualityScore: { lte: maxScore } },
        },
        data: {
          status: "rejected",
          reviewedBy: session.userId,
          reviewNotes: `[bulk reject] score <= ${maxScore}`,
          reviewedAt,
        },
      });
      if (res.count === 0) return { rejected: 0, idsRejetes: [] };
      const rejetees = await tx.reviewQueue.findMany({
        where: { id: { in: ids }, status: "rejected", reviewedBy: session.userId, reviewedAt },
        select: { id: true },
      });
      await tx.contentGenJob.updateMany({
        where: {
          reviewQueue: { id: { in: rejetees.map((r) => r.id) } },
          status: { in: ["needs_review", "quality_improving", "failed", "quarantined_critical"] },
        },
        data: { status: "cancelled", errorMessage: "review_rejected", completedAt: reviewedAt },
      });
      return { rejected: res.count, idsRejetes: rejetees.map((r) => r.id) };
    });
    // AUD-L35c — hors transaction : les sujets réservés par ces jobs redeviennent libres.
    await libererIntentionsApresRejet(idsRejetes);
    await logActivity({
      session,
      action: "content-gen.review.bulk-reject",
      targetType: "ReviewQueue",
      changes: { maxScore, count: rejected, selected: ids.length },
    });
    revalidatePath(adminBase());
    return { rejected };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "bulkRejectReviews" } });
    throw e;
  }
}

export async function rejectReview(id: string, notes: string): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  ReviewIdSchema.parse(id);
  ReviewNotesRequiredSchema.parse(notes);
  if (notes.trim().length < 5) throw new Error("notes_required");
  // P1-C fix audit 2026-05-15 — race atomique (idem approveReview).
  try {
    // Fiche et job dans UNE transaction (comme le rejet groupé) : pas de fiche rejetée au job resté
    // « à relire ».
    const rejetee = await prisma.$transaction(async (tx) => {
      const result = await tx.reviewQueue.updateMany({
        where: { id, status: "pending" },
        data: {
          status: "rejected",
          reviewedBy: session.userId,
          reviewNotes: notes,
          reviewedAt: new Date(),
        },
      });
      if (result.count === 0) return false;
      // A-P2-04 (audit content-gen 2026-06-05) — aligne le ContentGenJob : une review rejetée →
      // job `cancelled` (terminal, non publié).
      await tx.contentGenJob.updateMany({
        where: {
          reviewQueue: { id },
          status: { in: ["needs_review", "quality_improving", "failed", "quarantined_critical"] },
        },
        data: { status: "cancelled", errorMessage: "review_rejected", completedAt: new Date() },
      });
      return true;
    });
    if (!rejetee) return ficheDejaTraitee();
    // AUD-L35c — hors transaction : le sujet réservé par ce job redevient libre.
    await libererIntentionsApresRejet([id]);
    await logActivity({
      session,
      action: "content-gen.review.reject",
      targetType: "ReviewQueue",
      targetId: id,
      changes: { transition: "pending→rejected", notesLen: notes.length },
    });
    revalidatePath(adminBase());
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "rejectReview" } });
    throw e;
  }
}

/**
 * Demande de modifications sur une review (P1-14 fix audit opérationnel 2026-05-14).
 *
 * Will fournit un commentaire (≥ 10 chars) qui sert de guidance pour le worker
 * `content-quality-improver` au prochain pick. Bascule la review en
 * `needs_edits` (status enum jusque-là orphelin) et le ContentGenJob en
 * `quality_improving` (le worker picke ce statut).
 *
 * V1 = la guidance Will est stockée en `reviewNotes` mais pas encore
 * re-prompted vers le LLM (skeleton). V1.5+ = le quality-improver consomme
 * `reviewNotes` comme system prompt enrichi pour re-générer les sections.
 */
export async function requestEdits(id: string, comment: string): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  ReviewIdSchema.parse(id);
  ReviewNotesRequiredSchema.parse(comment);
  if (comment.trim().length < 10) {
    return {
      ok: false,
      message:
        "La consigne est trop courte : détaillez la modification demandée (10 caractères minimum).",
    };
  }

  try {
    const review = await prisma.reviewQueue.findUnique({
      where: { id },
      select: {
        jobId: true,
        status: true,
        // Fix 2026-08-15 (E4) — nécessaires au payload et au jobId de la boucle
        // qualité (cf. enqueue ci-dessous).
        job: {
          select: {
            qualityScore: true,
            qualityImprovementAttempts: true,
            contentType: true,
            createdBy: true,
            idempotencyKey: true,
            inputPayload: true,
            outputJsonRaw: true,
            campaign: { select: { status: true, archivedAt: true } },
          },
        },
      },
    });
    if (!review) throw new Error("review_not_found");
    if (review.status !== "pending") return ficheDejaTraitee();
    // Fermée ou en pause : refus avant toute écriture (sinon l'article attendrait, hors relecture).
    if (review.job.campaign && campagneArretee(review.job.campaign)) {
      const refusCampagne = campagneFermee(review.job.campaign)
        ? MESSAGE_CAMPAGNE_FERMEE
        : MESSAGE_CAMPAGNE_EN_PAUSE;
      return {
        ok: false,
        message: `${refusCampagne} Vous pouvez encore publier ou refuser la fiche.`,
      };
    }

    // Refus AVANT tout changement d'état : la fiche reste `pending`, rien n'est enfilé. Mêmes règles
    // que le worker de la boucle (module pur partagé), pour ne jamais accepter ici ce qu'il refuserait.
    const reglages = await readContentGenConfigDirect<ReglagesBoucleQualite>(
      "quality_loop",
      QUALITY_LOOP_DEFAUTS,
    );
    const depense = await readContentGenConfigDirect<unknown>("quality_loop_month_spent", null);
    const refus = refusDemande({
      reglages,
      depenseMoisUsd: depenseDuMois(depense, new Date()),
      contentType: review.job.contentType,
      essaisFaits: review.job.qualityImprovementAttempts,
      createdBy: review.job.createdBy,
      createurDepot: CREATEUR_DEPOT,
      essaiClaude: estJobEssaiClaude({
        idempotencyKey: review.job.idempotencyKey,
        inputPayload: review.job.inputPayload,
      }),
      sortie: review.job.outputJsonRaw,
    });
    if (refus) return { ok: false, message: refus };

    // Fix 2026-08-15 (audit e2e, E4) — garde AVANT la mutation : sans Redis,
    // poser `quality_improving` sans rien enfiler strandait le job à vie (le
    // seul producteur de `content-quality-improver` était le gen-worker —
    // 56 jobs figés depuis le 20/07 constatés en prod).
    const queue = getImproverQueue();
    if (!queue) {
      return {
        ok: false,
        message:
          "La file de réécriture est indisponible : la demande n'a pas pu partir. Rien n'a été modifié, réessayez plus tard.",
      };
    }

    // Deux demandes simultanées : seule la première change la fiche (gardée sur « en attente »),
    // la seconde ne met RIEN en file.
    let prise: boolean;
    try {
      prise = await prisma.$transaction(async (tx) => {
        const res = await tx.reviewQueue.updateMany({
          where: { id, status: "pending" },
          data: {
            status: "needs_edits",
            reviewedBy: session.userId,
            reviewNotes: comment.slice(0, 5000),
            reviewedAt: new Date(),
          },
        });
        if (res.count === 0) return false;
        // Un job relancé (ou en cours, ou en publication) entre la lecture et ici ne passe jamais
        // en `quality_improving` : l'erreur lève DANS la transaction, la fiche reste `pending`.
        const job = await tx.contentGenJob.updateMany({
          where: { id: review.jobId, status: { notIn: [...STATUTS_JOB_NON_REPRENABLES] } },
          data: { status: "quality_improving" },
        });
        if (job.count === 0) throw new JobDejaRepris();
        return true;
      });
    } catch (e) {
      // Refus lisible : rien n'a changé, rien n'est enfilé, rien pour Sentry.
      if (e instanceof JobDejaRepris) return { ok: false, message: MESSAGE_JOB_DEJA_REPRIS };
      throw e;
    }
    if (!prise) return ficheDejaTraitee();

    // Fix 2026-08-15 (audit e2e, E4) — enfile RÉELLEMENT le job dans la boucle
    // qualité. Le jobId inclut le numéro de tentative (`-a<n>`, même format que
    // le gen-worker et le balayage de reprise) : un jobId fixe `quality-<id>`
    // serait silencieusement dédupliqué par BullMQ dès la 2ᵉ passe. Ordre des
    // opérations : la transaction DB d'abord — si l'enqueue échoue malgré tout,
    // le job est `quality_improving` sans porteur, état que le balayage
    // `sweepStrandedQualityJobs` réinjecte sous 1 h (aucun état perdu).
    const bullJobId = `quality-${review.jobId}-a${review.job.qualityImprovementAttempts}`;
    const existing = await queue.getJob(bullJobId);
    const action = resolveReenqueueAction(existing ? await existing.getState() : null);
    if (action === "remove-then-enqueue" && existing) {
      await existing.remove();
    }
    if (action !== "skip-in-flight") {
      await queue.add(
        "improve",
        { contentGenJobId: review.jobId, previousScore: review.job.qualityScore ?? 0 },
        { jobId: bullJobId },
      );
    }
    await logActivity({
      session,
      action: "content-gen.review.request-edits",
      targetType: "ReviewQueue",
      targetId: id,
      changes: { transition: "pending→needs_edits", commentLen: comment.length },
    });
    revalidatePath(adminBase());
    return { ok: true };
  } catch (e) {
    Sentry.captureException(e, { tags: { area: "content-gen", action: "requestEdits" } });
    throw e;
  }
}

const MESSAGE_RESTAURATION_REFUSEE =
  "Cette version ne peut pas être remise : le texte a changé entre-temps ou la fiche n'est plus à relire. Rechargez la page. Rien n'a été modifié.";

/** Levée DANS la transaction pour annuler l'échange si la ligne a bougé. */
class RestaurationConcurrente extends Error {}

const nombreOuNull = (v: unknown): number | null => {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Sortie sans le retour du juge ni les marques d'une décision humaine liées à CE texte-là. */
function sansMarquesDeDecision(sortie: Record<string, unknown>): Record<string, unknown> {
  const copie = { ...sortie };
  delete copie.judgeIssues;
  delete copie[CLE_DEROGATION_RESERVES];
  delete copie[CLE_FORCAGE_SOUS_SEUIL];
  return copie;
}

/**
 * F135 — « Remettre cette version » : échange le texte actuel du job avec une version précédente.
 * Le texte actuel devient une version ; l'ancienne revient avec SES notes et SES preuves (fact-check,
 * barrières, empreinte) : une preuve absente de cette version reste absente, donc la garde de
 * publication refuse. Les dérogations et le retour du juge sont retirés des deux côtés. Aucune
 * approbation, aucun enfilage, aucune dépense. Écriture conditionnelle sur `startedAt`,
 * `qualityImprovementAttempts` et `updatedAt` lus : une ligne qui a bougé = refus, rien n'est écrit.
 * Le verdict de la porte n'est pas touché : il est recalculé à la publication sur le texte restauré,
 * et son empreinte ne correspond plus au texte précédent (les forçages le refusent).
 */
export async function restaurerVersionPrecedente(
  id: string,
  index: number,
  versionDu: string,
): Promise<ResultatAction> {
  const session = await requireAdmin();
  ReviewIdSchema.parse(id);
  // Refus RENVOYÉS (Next masque le texte d'une erreur levée) : index absent ou illisible = pas d'écriture.
  if (!Number.isInteger(index) || index < 0 || index > 100) {
    return { ok: false, message: MESSAGE_VERSION_NON_CHOISIE };
  }
  if (typeof versionDu !== "string" || versionDu.length === 0) {
    return { ok: false, message: MESSAGE_VERSION_NON_CHOISIE };
  }
  try {
    const fiche = await prisma.reviewQueue.findUnique({
      where: { id },
      select: { status: true, jobId: true },
    });
    if (!fiche) return { ok: false, message: "Fiche introuvable." };
    if (fiche.status !== "pending") return ficheDejaTraitee();
    const job = await prisma.contentGenJob.findUnique({
      where: { id: fiche.jobId },
      select: {
        status: true,
        startedAt: true,
        updatedAt: true,
        qualityImprovementAttempts: true,
        outputJsonRaw: true,
        qualityScore: true,
        seoScore: true,
        readabilityScore: true,
        plagiarismScore: true,
        doctrineCheckPassed: true,
        factCheckScore: true,
        editorialScore: true,
      },
    });
    if (!job) return { ok: false, message: "Génération introuvable." };
    if (job.status !== "needs_review" && job.status !== "failed") {
      return { ok: false, message: MESSAGE_REECRITURE_EN_COURS };
    }
    const actuelle = job.outputJsonRaw;
    if (typeof actuelle !== "object" || actuelle === null || Array.isArray(actuelle)) {
      return { ok: false, message: MESSAGE_RESTAURATION_REFUSEE };
    }
    const versions = lireVersions(actuelle);
    const choisie = Number.isInteger(index) ? versions[index] : undefined;
    if (!choisie) {
      return {
        ok: false,
        message: "Cette version n'existe pas (ou plus) : rechargez la page et choisissez-en une.",
      };
    }
    // La liste a pu bouger entre l'affichage et le clic (nouvelle version, restauration d'un autre onglet) :
    // l'index désignerait alors une autre version que celle vue.
    if (choisie.enregistreeLe !== versionDu) return { ok: false, message: MESSAGE_VERSION_CHANGEE };
    // Une version sans titre ou sans corps rendrait une fiche illisible : refus, rien n'est écrit.
    const sortieChoisie = choisie.sortie;
    if (
      typeof sortieChoisie["title"] !== "string" ||
      sortieChoisie["title"].trim() === "" ||
      typeof sortieChoisie["bodyHtml"] !== "string" ||
      sortieChoisie["bodyHtml"].trim() === ""
    ) {
      return { ok: false, message: MESSAGE_VERSION_INCOMPLETE };
    }
    // Une note qui n'est pas un nombre deviendrait `null` : `approveReview` l'accepte (« note inconnue »).
    if (typeof choisie.qualityScore !== "number" || !Number.isFinite(choisie.qualityScore)) {
      return { ok: false, message: MESSAGE_VERSION_SANS_NOTE };
    }
    const colonnesActuelles: ColonnesVersion = {
      qualityScore: nombreOuNull(job.qualityScore),
      seoScore: nombreOuNull(job.seoScore),
      readabilityScore: nombreOuNull(job.readabilityScore),
      plagiarismScore: nombreOuNull(job.plagiarismScore),
      doctrineCheckPassed: job.doctrineCheckPassed ?? null,
      factCheckScore: nombreOuNull(job.factCheckScore),
      editorialScore: nombreOuNull(job.editorialScore),
    };
    const maintenant = new Date();
    const courante = creerVersion(
      sansMarquesDeDecision(actuelle as Record<string, unknown>),
      colonnesActuelles,
      "restauration",
      maintenant,
    );
    const restantes = versions.filter((_, i) => i !== index);
    // L'adresse choisie par une personne reste celle de l'article, quelle que soit la version.
    const adresse = adresseCorrigee(choisie.sortie) ? choisie.sortie : actuelle;
    const nouvelleSortie = {
      ...garderAdresseCorrigee(sansMarquesDeDecision(choisie.sortie), adresse),
      versionsPrecedentes: ajouterVersion(restantes, courante),
    };
    // Ordre des verrous : fiche (`reviewQueue`) d'abord, job ensuite, comme les trois approbations
    // (leur `updateMany` conditionnel sur la fiche précède toute écriture du job) : pas d'interblocage.
    await prisma.$transaction(async (tx) => {
      const f = await tx.reviewQueue.updateMany({
        where: { id, status: "pending" },
        data: { status: "pending" },
      });
      if (f.count === 0) throw new RestaurationConcurrente();
      const j = await tx.contentGenJob.updateMany({
        where: {
          id: fiche.jobId,
          status: { in: ["needs_review", "failed"] },
          startedAt: job.startedAt,
          qualityImprovementAttempts: job.qualityImprovementAttempts,
          updatedAt: job.updatedAt,
        },
        data: {
          outputJsonRaw: nouvelleSortie as never,
          // Un job `failed` restauré redevient « à relire » et perd son message d'erreur : sans cela,
          // un essai BullMQ ou `drainFailedJobs` régénérerait le job et réécrirait le texte restauré.
          status: "needs_review",
          errorMessage: null,
          qualityScore: choisie.qualityScore ?? null,
          seoScore: choisie.seoScore ?? null,
          readabilityScore: choisie.readabilityScore ?? null,
          plagiarismScore: choisie.plagiarismScore ?? null,
          doctrineCheckPassed: choisie.doctrineCheckPassed ?? null,
          factCheckScore: choisie.factCheckScore ?? null,
          editorialScore: choisie.editorialScore ?? null,
        },
      });
      if (j.count === 0) throw new RestaurationConcurrente();
    });
    await logActivity({
      session,
      action: "content-gen.review.restaurer-version",
      targetType: "ReviewQueue",
      targetId: id,
      changes: { index, versionDu: choisie.enregistreeLe, jobId: fiche.jobId },
    });
    revalidatePath(adminBase());
    return { ok: true };
  } catch (e) {
    if (e instanceof RestaurationConcurrente) {
      return { ok: false, message: MESSAGE_RESTAURATION_REFUSEE };
    }
    signalerUneFois(e, { tags: { area: "content-gen", action: "restaurerVersionPrecedente" } });
    throw e;
  }
}

export async function promoteToTier1(id: string): Promise<ResultatAction> {
  const session = await requireAdmin();
  // Sprint Final P1-3 — Zod runtime validation.
  ReviewIdSchema.parse(id);
  // P1-C fix audit 2026-05-15 — promote autorisé depuis `pending` (skip approve)
  // ou `approved` (déjà passé par tier-2). Ne pas autoriser depuis rejected /
  // needs_edits / promoted_t1.
  try {
    // État d'avant, mémorisé pour le restituer à l'identique si l'envoi échoue.
    const avant = await prisma.reviewQueue.findUnique({
      where: { id },
      select: {
        jobId: true,
        status: true,
        reviewedBy: true,
        reviewedAt: true,
        promotedToTier1At: true,
        job: { select: { status: true } },
      },
    });
    // Le statut est contrôlé AVANT la note : une fiche déjà décidée répond « déjà traitée », pas
    // « note insuffisante ».
    if (
      avant &&
      typeof avant.status === "string" &&
      avant.status !== "pending" &&
      avant.status !== "approved"
    ) {
      return ficheDejaTraitee();
    }
    const sousSeuil = await refusSousSeuil(id);
    if (sousSeuil) return { ok: false, message: sousSeuil };
    const { reecriture: enReecriture, texte: nonForcable } = await lireRefusFiche(id);
    if (enReecriture) return { ok: false, message: enReecriture };
    const dementi = await refusFaitDementi(prisma, id);
    if (dementi) return { ok: false, message: dementi };
    if (nonForcable) return { ok: false, message: nonForcable };
    // Le worker de publication rejoue la porte : une promotion qu'il retiendrait est refusée ici.
    const porte = await porteABlancPourFiche(id);
    if (porte.retenue) return { ok: false, message: porte.message };
    const seuilBoucle = await lireSeuilBoucle();
    const reviewedAt = new Date();
    // Fiche ET job dans UNE transaction : pas de fiche « promue » au job resté en relecture.
    let promue: boolean;
    try {
      promue = await prisma.$transaction(async (tx) => {
        const result = await tx.reviewQueue.updateMany({
          // Gardé sur le statut lu : ce qui est restauré est bien l'état d'où l'on part. Le seuil est
          // rejoué dans la requête atomique, comme `approveReview` (note inconnue : pas de refus).
          where: {
            id,
            status:
              avant && (avant.status === "pending" || avant.status === "approved")
                ? avant.status
                : { in: ["pending", "approved"] },
            job: {
              status: { notIn: [...STATUTS_JOB_NON_APPROUVABLES] },
              OR: [{ qualityScore: null }, { qualityScore: { gte: seuilBoucle } }],
            },
          },
          data: {
            status: "promoted_t1",
            reviewedBy: session.userId,
            reviewedAt,
            promotedToTier1At: reviewedAt,
          },
        });
        if (result.count === 0) return false;
        await exigerTextePublieable(tx, id);
        // Bascule ContentGenJob → status `publishing` (transitionnel — le worker publish met à jour
        // `published` une fois l'Article inséré DB).
        if (avant) {
          await tx.contentGenJob.update({
            where: { id: avant.jobId },
            data: { status: "publishing" },
          });
        }
        return true;
      });
    } catch (e) {
      if (e instanceof RefusApresVerrou) return { ok: false, message: e.message };
      throw e;
    }
    if (!promue) {
      // Fiche encore en attente = c'est la note qui a changé : refus lisible, pas une « transition ».
      const apres = await refusSousSeuil(id);
      const statut = await readReviewStatus(id);
      if (apres && (statut === "pending" || statut === "approved")) {
        return { ok: false, message: apres };
      }
      // Réécriture démarrée entre la lecture et l'écriture : même refus qu'à l'approbation.
      const reecrit = await refusReecriture(id);
      if (reecrit && statut === "pending") return { ok: false, message: reecrit };
      return ficheDejaTraitee();
    }
    const review = avant ? { jobId: avant.jobId } : null;
    // Enqueue publish-worker en mode tier-1 indexable.
    try {
      await enqueuePublish(id, true);
    } catch (e) {
      // Pas de fiche « promue » sans publication : retour en attente (si intacte), job en relecture.
      try {
        // Fiche PUIS job dans UNE transaction : jamais une fiche restaurée au job resté `publishing`
        // (ni l'inverse). Gardé sur reviewedAt : une fiche re-promue entre-temps n'est pas défaite, et
        // le job ne repasse en relecture que si une ligne a réellement changé.
        await prisma.$transaction(async (tx) => {
          const remise = await tx.reviewQueue.updateMany({
            where: { id, status: "promoted_t1", reviewedBy: session.userId, reviewedAt },
            data: {
              status: avant?.status === "approved" ? "approved" : "pending",
              reviewedBy: avant?.reviewedBy ?? null,
              reviewedAt: avant?.reviewedAt ?? null,
              promotedToTier1At: avant?.promotedToTier1At ?? null,
            },
          });
          if (remise.count > 0 && review) {
            // Gardé sur `publishing` : un job que le worker a déjà fait avancer n'est pas rétrogradé.
            await tx.contentGenJob.updateMany({
              where: { id: review.jobId, status: "publishing" },
              data: { status: avant?.job?.status ?? "needs_review" },
            });
          }
        });
      } catch (e2) {
        Sentry.captureException(e2, {
          tags: { area: "content-gen", action: "promoteToTier1.compensation" },
          extra: { reviewQueueId: id },
        });
      }
      throw new Error(ERREUR_PUBLICATION_NON_ENFILEE, { cause: e });
    }
    await logActivity({
      session,
      action: "content-gen.review.promote-tier1",
      targetType: "ReviewQueue",
      targetId: id,
      changes: { promoted: true },
    });
    revalidatePath(adminBase());
    return { ok: true };
  } catch (e) {
    signalerUneFois(e, { tags: { area: "content-gen", action: "promoteToTier1" } });
    throw e;
  }
}

const MESSAGE_FILE_INJOIGNABLE =
  "File de publication injoignable : rien n'est publié, la fiche reste à relire. Réessayez dans un moment.";

/** Un article a un titre ou un corps : « Publier quand même » n'invente pas de texte. */
function texteExiste(sortie: unknown): boolean {
  if (typeof sortie !== "object" || sortie === null) return false;
  const corps = (sortie as Record<string, unknown>)["bodyHtml"];
  return typeof corps === "string" && corps.replace(/<[^>]*>/g, "").trim().length > 0;
}

/** Les problèmes d'une fiche, par la MÊME fonction que les écrans (trace et refus). */
async function listerProblemes(
  id: string,
  job:
    | {
        id?: string | null;
        contentType?: string | null;
        inputPayload?: unknown;
        outputJsonRaw?: unknown;
        outputBlogPostId?: string | null;
        qualityScore?: number | null;
        errorMessage?: string | null;
      }
    | null
    | undefined,
): Promise<string[]> {
  if (!job) return [];
  const seuil = await lireSeuilBoucle().catch(() => null);
  const problemes = await listerProblemesDesFiches(
    [
      {
        reviewId: id,
        jobId: job.id ?? id,
        contentType: job.contentType ?? "",
        inputPayload: job.inputPayload,
        outputJsonRaw: job.outputJsonRaw,
        outputBlogPostId: job.outputBlogPostId,
        qualityScore: job.qualityScore,
        errorMessage: job.errorMessage,
      },
    ],
    { seuil },
  );
  return problemes.get(id) ?? [];
}

/**
 * « Approuver quand même » (C52, décision de Will du 22/12/2026) : approuve ET publie en ignorant TOUTE
 * la porte qualité (forme ET fond, note sous le seuil, fact-check). Même contrôle d'accès qu'`approveReview`
 * (administrateur connecté) et, comme la console, un rôle qui peut écrire. Le drapeau `forcer` part dans
 * la charge du job de publication : le worker ne re-bloque pas. Trace dans `reviewNotes` (aucune migration).
 * Restent refusés : une réécriture en cours, une fiche déjà traitée, un texte changé depuis l'affichage et
 * un interdit de publication (doctrine de surface : marque, droit, prix), qui n'est pas la porte qualité.
 * AUD-L7 : motif écrit obligatoire, journalisé (qui, quand, pourquoi) dans la transaction de
 * l'approbation ; un fait contredit par la vérification des faits refuse le forçage.
 *
 * `derogation` (« Publier quand même », case cochée) : super_admin seulement. TOUS les refus de
 * contenu (interdits, faits contredits ou démentis, porte, note) deviennent des avertissements,
 * écrits avec qui, quand, pourquoi et la liste des problèmes dans la note de la fiche et au journal,
 * dans la transaction. Restent refusés : texte absent, réécriture en cours, texte changé, fiche déjà
 * traitée, file injoignable.
 */
export async function approveReviewEnForcant(
  id: string,
  motif: string,
  empreinteTexteVu?: string,
  derogation?: boolean,
): Promise<ResultatAction> {
  const session = await requireAdmin();
  if (!peutEcrire(session.role)) {
    return { ok: false, message: "Votre rôle permet de lire cette page, pas d'y décider." };
  }
  const derogee = derogation === true;
  if (derogee && session.role !== "super_admin") {
    return { ok: false, message: "« Publier quand même » est réservé au rôle super_admin." };
  }
  ReviewIdSchema.parse(id);
  const motifLu = SchemaMotifForcage.safeParse(motif);
  if (!motifLu.success) return { ok: false, message: MESSAGE_MOTIF_FORCAGE };
  if (empreinteMalFormee(empreinteTexteVu)) return { ok: false, message: MESSAGE_TEXTE_CHANGE };
  try {
    const review = await prisma.reviewQueue.findUnique({
      where: { id },
      select: {
        status: true,
        jobId: true,
        job: {
          select: {
            id: true,
            contentType: true,
            inputPayload: true,
            outputJsonRaw: true,
            outputBlogPostId: true,
            qualityScore: true,
            errorMessage: true,
          },
        },
      },
    });
    if (!review) throw new Error("review_not_found");
    if (review.status !== "pending") return ficheDejaTraitee();
    const enReecriture = await refusReecriture(id, derogee);
    if (enReecriture) return { ok: false, message: enReecriture };
    const texteChange = refusTexteChange(empreinteTexteVu, review.job?.outputJsonRaw);
    if (texteChange) return { ok: false, message: texteChange };
    // Fait contredit d'abord (message qui cite le fait), puis prix, financement et texte caché.
    // Sous dérogation, ces contrôles ne refusent plus : ils sont listés et tracés.
    let problemes: string[] = [];
    if (derogee) {
      if (!texteExiste(review.job?.outputJsonRaw)) {
        return {
          ok: false,
          message: "Aucun texte à publier : la fiche n'a pas de corps d'article.",
        };
      }
      if (!process.env.REDIS_URL) return { ok: false, message: MESSAGE_FILE_INJOIGNABLE };
      problemes = await listerProblemes(id, review.job);
    }
    const refuser = async (message: string): Promise<ResultatAction> => ({
      ok: false,
      message,
      problemes: await listerProblemes(id, review.job),
    });
    const contreditAvant = faitsContredits(review.job?.outputJsonRaw);
    const nonForcable = contreditAvant.length === 0 ? refusDuTexte(review.job) : null;
    if (nonForcable && !derogee) return refuser(nonForcable);
    const fautes = controlerSurfacePublication(
      (review.job?.outputJsonRaw ?? {}) as Record<string, unknown>,
      {
        actualite: review.job?.contentType === "blog_from_rss",
        financementPublicAutorise: financementPublicAutoriseAujourdhui(),
      },
    ).filter(
      (v) => !(v.code.startsWith("formule-refusee:") && !formuleRefuseeEstBloquante(v.code)),
    );
    if (fautes.length > 0 && !derogee) {
      return refuser(
        `Interdit de publication dans le texte (${resumerViolations(fautes)}) : même en forçant, ce texte ne part pas.`,
      );
    }
    // Refus avant toute écriture ; rejoué après le verrou, sur les faits frais.
    const dejaDementi = derogee ? null : await refusFaitDementi(prisma, id);
    if (dejaDementi) return refuser(dejaDementi);
    const reviewedAt = new Date();
    let ipAddress: string | null = null;
    let userAgent: string | null = null;
    try {
      const h = await headers();
      ipAddress = ipVisiteurOuNull(h)?.slice(0, 64) ?? null;
      userAgent = h.get("user-agent")?.slice(0, 2000) ?? null;
    } catch {
      // Hors requête (tests) : la ligne s'écrit sans IP ni navigateur.
    }
    const cible = separerCible(id, {
      transition: "pending→approved",
      reviewId: id,
      forcer: true,
      motif: motifLu.data,
      par: session.userId,
      le: reviewedAt.toISOString(),
      ...(derogee
        ? {
            derogationTotale: true,
            problemes,
            empreinte: empreinteSortie(review.job?.outputJsonRaw),
          }
        : {}),
    });
    // Approbation ET trace dans la même transaction : jamais un forçage sans son motif au journal.
    // Verrou de fiche D'ABORD, puis texte et faits relus : tout refus annule l'approbation.
    const approuver = prisma.$transaction(async (tx) => {
      const maj = await tx.reviewQueue.updateMany({
        where: {
          id,
          status: "pending",
          job: {
            status: {
              notIn: derogee ? [...STATUTS_JOB_EN_REECRITURE] : [...STATUTS_JOB_NON_APPROUVABLES],
            },
          },
        },
        data: {
          status: "approved",
          reviewedBy: session.userId,
          reviewNotes: derogee
            ? notesDerogation({
                le: reviewedAt,
                par: session.userId,
                motif: motifLu.data,
                problemes,
              })
            : notesApprobationForcee(reviewedAt),
          reviewedAt,
        },
      });
      if (maj.count === 0) return maj;
      const frais = await tx.reviewQueue.findUnique({
        where: { id },
        select: { job: { select: { outputJsonRaw: true } } },
      });
      const change = refusTexteChange(empreinteTexteVu, frais?.job?.outputJsonRaw);
      if (change) throw new RefusApresVerrou(change);
      if (derogee) {
        // La trace porte l'empreinte du texte listé : un texte modifié entre-temps annule tout.
        if (
          empreinteSortie(frais?.job?.outputJsonRaw) !== empreinteSortie(review.job?.outputJsonRaw)
        ) {
          throw new RefusApresVerrou(MESSAGE_TEXTE_CHANGE);
        }
      }
      // Fait démenti : motif ou pas, il faut d'abord corriger.
      const dementi = derogee ? null : await refusFaitDementi(tx, id);
      if (dementi) throw new RefusApresVerrou(dementi);
      const actuel = await tx.reviewQueue.findUnique({
        where: { id },
        select: {
          job: { select: { id: true, contentType: true, inputPayload: true, outputJsonRaw: true } },
        },
      });
      const interdit = derogee ? null : refusDuTexte(actuel?.job);
      if (interdit) throw new RefusApresVerrou(interdit);
      await tx.activityLog.create({
        data: {
          adminUserId: session.userId,
          action: "content-gen.review.approve-en-forcant",
          targetType: "ReviewQueue",
          targetId: cible.targetId,
          changes: cible.changes as never,
          ipAddress,
          userAgent,
        },
      });
      return maj;
    });
    let res: { count: number };
    try {
      res = await approuver;
    } catch (e) {
      if (e instanceof RefusApresVerrou) return refuser(e.message);
      throw e;
    }
    if (res.count === 0) return ficheDejaTraitee();
    try {
      if (derogee) await enqueuePublish(id, true, true, true);
      else await enqueuePublish(id, true, true);
    } catch (e) {
      const compensation = annulerEtSignaler(e, {
        id,
        userId: session.userId,
        reviewedAt,
        action: "approveReviewEnForcant.enqueue",
        apresCompensation: async () => {
          await logActivity({
            session,
            action: "content-gen.review.approve-en-forcant.annule",
            targetType: "ReviewQueue",
            targetId: UUID_JOURNAL.test(id) ? id : null,
            changes: {
              reviewId: id,
              jobId: review.jobId,
              raison: ERREUR_PUBLICATION_NON_ENFILEE,
              userId: session.userId,
              le: new Date().toISOString(),
            },
          });
        },
      });
      // Sous dérogation, le refus est RENVOYÉ avec un message clair (Next masque une erreur levée).
      if (!derogee) await compensation;
      return await compensation.catch(() => ({ ok: false, message: MESSAGE_FILE_INJOIGNABLE }));
    }
    revalidatePath(adminBase());
    return { ok: true };
  } catch (e) {
    signalerUneFois(e, { tags: { area: "content-gen", action: "approveReviewEnForcant" } });
    throw e;
  }
}
