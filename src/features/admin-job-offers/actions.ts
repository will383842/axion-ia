// Server Actions admin /offres-emploi — système carrières DB-piloté.
// Calqué sur src/features/admin-faq/actions.ts (auth inline, Zod, activityLog,
// revalidatePath, pingIndexNow). Ajouts : setFilled, clone, hard-delete
// super_admin (purge CV des candidatures avant cascade). FR seul indexé (EN off).

"use server";

import { z } from "zod";
import { revalidatePath, revalidateTag } from "next/cache";
import { compterOffresSansLieu, offreAUnLieu } from "@/lib/seo/offres-sans-lieu";
import { modeFormateurFreelance } from "@/lib/careers/formulaire-formateur-freelance";
import { auth } from "@/auth";
import { peutConsulter, peutGererLesOffres, estSuperAdmin } from "@/server/auth/habilitations";
import { prisma } from "@/lib/prisma";
import { champDuRefus, messageZod } from "@/lib/formulaire/message-zod";
import { getClientIp } from "@/lib/client-ip";
import { adminPath } from "@/lib/admin-path";
import { SITE_URL } from "@/lib/seo";
import { pingIndexNow } from "@/lib/indexnow";
import { enqueueGoogleIndexingForUrls } from "@/server/content-gen/indexing/enqueue";
import { isJobOfferIndexable } from "@/lib/careers/job-offers";
import { normalizeApplicantCountries } from "@/lib/careers/format";
import {
  natureAEnregistrer,
  type NatureCollaborationOffre,
} from "@/lib/careers/formateur-freelance";
import { lireEtatsEntree } from "@/server/qualiopi/formateurs-independants/interrupteurs-lecture";
import { CAREER_CATEGORY_SLUGS } from "@/content/careers/categories";

/**
 * L'offre est-elle lue comme une mission freelance (même décision que la page) ? Repli : non.
 * Ici et non dans `src/lib/seo` : la lecture des interrupteurs relève du domaine Qualiopi, que ce
 * fichier consomme déjà (cloisonnement, `qualiopi:isolation-check`).
 */
async function offreEstMissionFreelance(
  offer: Parameters<typeof modeFormateurFreelance>[0]["offre"],
): Promise<boolean> {
  try {
    const e = await lireEtatsEntree();
    return modeFormateurFreelance({
      formulaireAllume: e.formulaire_freelance,
      natureLue: e.nature_offre,
      offre: offer,
    });
  } catch {
    return false;
  }
}
import type {
  JobCategory,
  JobWorkMode,
  JobOffer,
  PublishStatus,
  Prisma,
} from "../../../prisma/generated/client";

const LIST_CATEGORIES = [...CAREER_CATEGORY_SLUGS, "all"] as const;

/**
 * Signale une offre aux moteurs. Deux canaux complémentaires (fire-and-forget) :
 *  - IndexNow (Bing/Yandex) : toujours, ping direct synchrone.
 *  - Google Indexing API : seulement si `GOOGLE_INDEXING_API_ENABLED=true`.
 *    Une offre est un `JobPosting` → l'un des 2 types que Google honore
 *    réellement via cette API (contrairement aux articles). Sur `publish`, on
 *    n'émet `URL_UPDATED` que si l'offre est vraiment indexable (sinon on
 *    demanderait à Google d'indexer une page noindex) ; `offer` fournit alors
 *    l'état (tier / pourvue / expiration) pour ce contrôle.
 */
function pingOfferIndexing(
  slug: string,
  event: "publish" | "delete",
  offer?: Pick<JobOffer, "status" | "filledAt" | "indexationTier" | "validThrough">,
  /** Offre sans lieu : `buildJobPostingJsonLd` rendrait null, on ne signale pas à Google. */
  sansLieu = false,
): void {
  const url = `${SITE_URL}/fr/carrieres/${slug}`;
  pingIndexNow([url], `joboffer:${event}`);
  // Toute offre publiée porte un JobPosting (décision de Will, 09/12/2026), vivier compris :
  // même chemin pour toutes, URL_UPDATED à la publication, URL_DELETED à l'archivage.
  // Guard : sur publish, ne pinger Google que si l'offre est réellement indexable.
  if (event === "publish" && offer && !isJobOfferIndexable(offer)) return;
  if (event === "publish" && sansLieu) return;
  void enqueueGoogleIndexingForUrls({
    entityId: `joboffer-${slug}`,
    urls: [url],
    origin: "manual",
    lifecycleEvent: event,
  }).catch(() => {});
}

async function requireAdminWrite() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("unauthorized");
  const role = (session.user as { role?: string }).role;
  // Lot 6 — le prédicat du SSOT (`ROLES_GESTION_OFFRE`), même périmètre qu'avant.
  if (!peutGererLesOffres(role)) {
    throw new Error("forbidden");
  }
  return { userId: session.user.id, role };
}
/**
 * CONSULTER une offre d'emploi.
 *
 * 🔴 LOT 6 — CETTE GARDE NE TESTAIT AUCUN RÔLE, et c'est mot pour mot le défaut
 * que le SSOT déclare fermé pour les candidatures (`habilitations.ts`, la note
 * de `ROLES_DOSSIER_CANDIDAT` : « son `requireAdminRead()` ne testait AUCUN
 * rôle… »). Il avait survécu dans le module jumeau, sur les offres.
 *
 * ⚠️ Le périmètre effectif ne change PAS : `peutConsulter` vaut
 * `ROLES_CONSULTATION`, c'est-à-dire les six rôles — consulter une offre reste
 * ouvert à toute la console, et ce n'est pas un secret : une offre publiée est
 * publique. Ce que ce changement corrige n'est pas QUI passe, c'est le SENS de
 * la garde : une vérification absente **échoue ouvert**, y compris sur un rôle
 * inconnu, `null`, ou une session forgée sans rôle. `peutConsulter` refuse par
 * défaut. On remplace une permission accidentelle par une permission décidée.
 *
 * 🔑 Ça compte parce que ces actions sont des `"use server"` : chaque export
 * est un point d'entrée réseau, et `getJobOfferDetailAction` rend les
 * `screeningQuestions`, qui ne sont pas publiées avec l'offre.
 */
async function requireAdminRead() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("unauthorized");
  const role = (session.user as { role?: string }).role;
  if (!peutConsulter(role)) throw new Error("forbidden");
  return session.user.id;
}
async function requireSuperAdmin() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("unauthorized");
  const role = (session.user as { role?: string }).role;
  // Lot 6 — geste irréversible : le prédicat du SSOT, même périmètre qu'avant.
  if (!estSuperAdmin(role)) throw new Error("forbidden");
  return { userId: session.user.id, role };
}

// ============================================================
// list
// ============================================================

const listSchema = z.object({
  category: z.enum(LIST_CATEGORIES).default("all"),
  status: z.enum(["draft", "published", "archived", "all"]).default("all"),
  search: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(100).default(50),
});
export type ListJobOffersInput = z.infer<typeof listSchema>;

export interface JobOfferListItem {
  id: string;
  slug: string;
  category: JobCategory;
  status: PublishStatus;
  workMode: JobWorkMode;
  titleFr: string;
  /** L0g — affichée seulement quand `formateurs.nature_offre` est allumé. */
  natureCollaboration: NatureCollaborationOffre;
  city: string | null;
  displayOrder: number;
  viewCount: number;
  filledAt: Date | null;
  validThrough: Date | null;
  updatedAt: Date;
  /** Date de publication EFFECTIVE (publishedAt ?? datePosted) — celle que
   *  Google for Jobs voit dans le JSON-LD (même règle que job-posting.ts). */
  postedAt: Date;
  applicationsCount: number;
}

export async function listJobOffersAction(input: Partial<ListJobOffersInput> = {}) {
  await requireAdminRead();
  const parsed = listSchema.parse(input);
  const where: Record<string, unknown> = {};
  if (parsed.category !== "all") where.category = parsed.category;
  if (parsed.status !== "all") where.status = parsed.status;
  if (parsed.search && parsed.search.length >= 2) {
    where.OR = [
      { titleFr: { contains: parsed.search, mode: "insensitive" } },
      { titleEn: { contains: parsed.search, mode: "insensitive" } },
      { slug: { contains: parsed.search, mode: "insensitive" } },
    ];
  }
  const [total, rows] = await Promise.all([
    prisma.jobOffer.count({ where }),
    prisma.jobOffer.findMany({
      where,
      orderBy: [{ status: "asc" }, { displayOrder: "asc" }, { updatedAt: "desc" }],
      skip: (parsed.page - 1) * parsed.pageSize,
      take: parsed.pageSize,
      select: {
        id: true,
        slug: true,
        category: true,
        status: true,
        workMode: true,
        titleFr: true,
        natureCollaboration: true,
        city: true,
        displayOrder: true,
        viewCount: true,
        filledAt: true,
        validThrough: true,
        updatedAt: true,
        publishedAt: true,
        datePosted: true,
        _count: { select: { applications: true } },
      },
    }),
  ]);
  const items: JobOfferListItem[] = rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    category: r.category,
    status: r.status,
    workMode: r.workMode,
    titleFr: r.titleFr,
    natureCollaboration: r.natureCollaboration,
    city: r.city,
    displayOrder: r.displayOrder,
    viewCount: r.viewCount,
    filledAt: r.filledAt,
    validThrough: r.validThrough,
    updatedAt: r.updatedAt,
    postedAt: r.publishedAt ?? r.datePosted,
    applicationsCount: r._count.applications,
  }));
  return {
    items,
    total,
    page: parsed.page,
    pageSize: parsed.pageSize,
    totalPages: Math.max(1, Math.ceil(total / parsed.pageSize)),
  };
}

// ============================================================
// getDetail
// ============================================================

export async function getJobOfferDetailAction(id: string) {
  await requireAdminRead();
  return prisma.jobOffer.findUnique({ where: { id } });
}

// ============================================================
// upsert — create + edit
// ============================================================

const slugSchema = z
  .string()
  .min(3)
  .max(180)
  .regex(/^[a-z0-9-]+$/);

/** "" → undefined (pour champs date/number optionnels venant d'un FormData). */
const emptyToUndef = (v: unknown) => (v === "" || v === null ? undefined : v);
const optDate = z.preprocess(emptyToUndef, z.coerce.date().optional());
const optInt = z.preprocess(emptyToUndef, z.coerce.number().int().optional());
const boolFromForm = z.preprocess(
  (v) => v === "true" || v === "on" || v === true || v === "1",
  z.boolean(),
);

/** Libellés tels qu'affichés à l'écran. */
const LIBELLES = {
  slug: "Slug (URL)",
  status: "Statut",
  category: "Catégorie",
  titleFr: "Titre (FR)",
  titleEn: "Titre (EN)",
  summaryFr: "Résumé (FR)",
  summaryEn: "Résumé (EN)",
  bodyFr: "Corps de l'offre (FR)",
  bodyEn: "Corps de l'offre (EN)",
  employmentType: "Type de contrat (Google)",
  secondaryEmploymentType: "Second type",
  workMode: "Mode de travail",
  city: "Ville",
  region: "Région",
  country: "Pays (ISO2)",
  applicantCountries: "Candidatures acceptées depuis",
  salaryMin: "Salaire min",
  salaryMax: "Salaire max",
  salaryPeriod: "Période",
  salaryCurrency: "Devise",
  contractLabel: "Type affiché",
  startDate: "Prise de poste",
  applicationDeadline: "Date limite candidature",
  remoteDaysPerWeek: "Jours à distance / sem",
  teamName: "Équipe",
  managerName: "Manager",
  heroImagePath: "Image éditoriale",
  metaTitle: "Meta title",
  metaDescription: "Meta description",
  indexationTier: "Indexation",
  ogImagePath: "OG image",
  validThrough: "Expiration (Google)",
  displayOrder: "Ordre",
};

const upsertSchema = z.object({
  id: z.string().uuid().optional(),
  slug: slugSchema,
  status: z.enum(["draft", "published", "archived"]).default("draft"),
  category: z.enum(CAREER_CATEGORY_SLUGS),
  titleFr: z.string().min(3).max(160),
  // EN optionnel (site FR-only) : si vide → fallback FR à la construction des data.
  titleEn: z.string().max(160).optional().default(""),
  summaryFr: z.string().min(10).max(320),
  summaryEn: z.string().max(320).optional().default(""),
  bodyFr: z.string().min(1),
  bodyJsonFr: z.string().optional(),
  bodyTextFr: z.string().default(""),
  bodyEn: z.string().optional().default(""),
  bodyJsonEn: z.string().optional(),
  bodyTextEn: z.string().default(""),
  employmentType: z.string().max(20).default("FULL_TIME"),
  // Second type schema.org optionnel ("" → undefined → null en base).
  secondaryEmploymentType: z.preprocess(emptyToUndef, z.string().max(20).optional()),
  workMode: z.enum(["on_site", "hybrid", "remote"]).default("on_site"),
  city: z.preprocess(emptyToUndef, z.string().max(120).optional()),
  region: z.preprocess(emptyToUndef, z.string().max(120).optional()),
  country: z.string().length(2).default("FR"),
  // Pays d'où l'on accepte les candidatures — saisis en clair, séparés par des
  // virgules (« FR, BE, MA »). Vide = France seule. Codes ISO 3166-1 alpha-2 ;
  // ce qui n'en est pas un est ignoré silencieusement par la normalisation.
  applicantCountries: z.preprocess(emptyToUndef, z.string().max(300).optional()),
  salaryMin: optInt,
  salaryMax: optInt,
  salaryPeriod: z.string().max(10).default("YEAR"),
  salaryCurrency: z.string().max(3).default("EUR"),
  salaryVisible: boolFromForm.default(true),
  isCommission: boolFromForm.default(false),
  requiresDriverLicense: boolFromForm.default(false),
  requiresVehicle: boolFromForm.default(false),
  screeningQuestions: z.preprocess(emptyToUndef, z.string().optional()),
  contractLabel: z.preprocess(emptyToUndef, z.string().max(60).optional()),
  startDate: optDate,
  applicationDeadline: optDate,
  remoteDaysPerWeek: optInt,
  perks: z.preprocess(emptyToUndef, z.string().optional()),
  jobLocations: z.preprocess(emptyToUndef, z.string().optional()),
  teamName: z.preprocess(emptyToUndef, z.string().max(120).optional()),
  managerName: z.preprocess(emptyToUndef, z.string().max(120).optional()),
  heroImagePath: z.preprocess(emptyToUndef, z.string().max(255).optional()),
  metaTitle: z.preprocess(emptyToUndef, z.string().max(70).optional()),
  metaDescription: z.preprocess(emptyToUndef, z.string().max(160).optional()),
  indexationTier: z
    .enum(["tier_1_indexable", "tier_2_noindex_follow", "tier_3_noindex_nofollow"])
    .default("tier_1_indexable"),
  ogImagePath: z.preprocess(emptyToUndef, z.string().max(255).optional()),
  validThrough: optDate,
  displayOrder: z.coerce.number().int().min(0).default(0),
});

export type UpsertJobOfferState =
  | { ok: true; id: string; created: boolean }
  | { ok: false; error: string; champ?: string | undefined };

/** Parse un JSON optionnel ; retourne undefined si vide/invalide (champ optionnel). */
function parseJsonField(raw: string | undefined): Prisma.InputJsonValue | undefined {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as Prisma.InputJsonValue;
  } catch {
    return undefined;
  }
}

export async function upsertJobOfferAction(
  _prev: UpsertJobOfferState,
  formData: FormData,
): Promise<UpsertJobOfferState> {
  let session;
  try {
    session = await requireAdminWrite();
  } catch {
    return { ok: false, error: "Permission insuffisante." };
  }

  const raw = Object.fromEntries(formData.entries());
  // TiptapEditor name="bodyFr" émet bodyFr_html / bodyFr_json / bodyFr_text.
  const mapped = {
    ...raw,
    bodyFr: raw["bodyFr_html"],
    bodyJsonFr: raw["bodyFr_json"],
    bodyTextFr: raw["bodyFr_text"],
    bodyEn: raw["bodyEn_html"],
    bodyJsonEn: raw["bodyEn_json"],
    bodyTextEn: raw["bodyEn_text"],
  };
  const parsed = upsertSchema.safeParse(mapped);
  if (!parsed.success) {
    return {
      ok: false,
      error: messageZod(parsed.error, LIBELLES),
      champ: champDuRefus(parsed.error),
    };
  }
  const d = parsed.data;

  // publishedAt : posé à la 1re publication, conservé ensuite.
  const existing = d.id
    ? await prisma.jobOffer.findUnique({
        where: { id: d.id },
        select: {
          publishedAt: true,
          slug: true,
          status: true,
          filledAt: true,
          indexationTier: true,
          validThrough: true,
          natureCollaboration: true,
          _count: { select: { applications: true } },
        },
      })
    : null;

  // L0g — nature de la collaboration. Éteint (`formateurs.nature_offre`
  // absent) : déduite comme au remplissage du schéma n° 1, aucun choix lu.
  const { nature_offre: natureLue } = await lireEtatsEntree();
  const demandee = formData.get("natureCollaboration");
  const nature = natureAEnregistrer({
    natureLue,
    offre: {
      slug: d.slug,
      titleFr: d.titleFr,
      employmentType: d.employmentType,
      secondaryEmploymentType: d.secondaryEmploymentType ?? null,
    },
    actuelle: existing?.natureCollaboration ?? null,
    demandee: demandee === "freelance" || demandee === "salarie" ? demandee : null,
    aDesCandidatures: (existing?._count?.applications ?? 0) > 0,
  });
  if (!nature.ok) return { ok: false, error: nature.error, champ: "natureCollaboration" };
  const publishedAt =
    d.status === "published"
      ? (existing?.publishedAt ?? new Date())
      : (existing?.publishedAt ?? null);

  // Champs JSON : inclus uniquement si présents (jamais `undefined` explicite,
  // jamais `null` brut — Prisma Json rejette null sans sentinelle).
  const bodyJsonFr = parseJsonField(d.bodyJsonFr);
  const bodyJsonEn = parseJsonField(d.bodyJsonEn);
  const screeningQuestions = parseJsonField(d.screeningQuestions);
  const perks = parseJsonField(d.perks);
  const jobLocations = parseJsonField(d.jobLocations);

  // JSON invalide saisi par l'admin : remonter une erreur plutôt que l'avaler.
  if (d.screeningQuestions && screeningQuestions === undefined) {
    return {
      ok: false,
      error: "Questions de l'offre : JSON invalide.",
      champ: "screeningQuestions",
    };
  }
  if (d.perks && perks === undefined) {
    return { ok: false, error: "Avantages : JSON invalide.", champ: "perks" };
  }
  if (d.jobLocations && jobLocations === undefined) {
    return {
      ok: false,
      error: "Zone d'emploi multi-villes : JSON invalide.",
      champ: "jobLocations",
    };
  }

  const data = {
    slug: d.slug,
    status: d.status,
    category: d.category,
    titleFr: d.titleFr,
    // FR-only : EN vide → on recopie le FR (fallback, jamais de champ EN vide en DB).
    titleEn: d.titleEn || d.titleFr,
    summaryFr: d.summaryFr,
    summaryEn: d.summaryEn || d.summaryFr,
    bodyFr: d.bodyFr,
    bodyTextFr: d.bodyTextFr,
    bodyEn: d.bodyEn || d.bodyFr,
    bodyTextEn: d.bodyTextEn || d.bodyTextFr,
    employmentType: d.employmentType,
    natureCollaboration: nature.nature,
    // Garde-fou : un second type identique au premier n'apporte rien → null.
    secondaryEmploymentType:
      d.secondaryEmploymentType && d.secondaryEmploymentType !== d.employmentType
        ? d.secondaryEmploymentType
        : null,
    workMode: d.workMode,
    city: d.city ?? null,
    region: d.region ?? null,
    country: d.country,
    applicantCountries: normalizeApplicantCountries(d.applicantCountries?.split(",")),
    salaryMin: d.salaryMin ?? null,
    salaryMax: d.salaryMax ?? null,
    salaryPeriod: d.salaryPeriod,
    salaryCurrency: d.salaryCurrency,
    salaryVisible: d.salaryVisible,
    isCommission: d.isCommission,
    requiresDriverLicense: d.requiresDriverLicense,
    requiresVehicle: d.requiresVehicle,
    contractLabel: d.contractLabel ?? null,
    startDate: d.startDate ?? null,
    applicationDeadline: d.applicationDeadline ?? null,
    remoteDaysPerWeek: d.remoteDaysPerWeek ?? null,
    teamName: d.teamName ?? null,
    managerName: d.managerName ?? null,
    heroImagePath: d.heroImagePath ?? null,
    metaTitle: d.metaTitle ?? null,
    metaDescription: d.metaDescription ?? null,
    indexationTier: d.indexationTier,
    ogImagePath: d.ogImagePath ?? null,
    validThrough: d.validThrough ?? null,
    displayOrder: d.displayOrder,
    publishedAt,
    ...(bodyJsonFr !== undefined ? { bodyJsonFr } : {}),
    ...(bodyJsonEn !== undefined ? { bodyJsonEn } : {}),
    ...(screeningQuestions !== undefined ? { screeningQuestions } : {}),
    ...(perks !== undefined ? { perks } : {}),
    ...(jobLocations !== undefined ? { jobLocations } : {}),
  };

  try {
    const created = !d.id;
    const offer = d.id
      ? await prisma.jobOffer.update({ where: { id: d.id }, data })
      : await prisma.jobOffer.create({ data });
    await prisma.activityLog.create({
      data: {
        adminUserId: session.userId,
        action: created ? "joboffer.created" : "joboffer.updated",
        targetType: "job_offer",
        targetId: offer.id,
        ipAddress: await getClientIp(),
      },
    });
    revalidatePath(adminPath("fr", "offres-emploi"));
    revalidatePath("/fr/carrieres");
    revalidatePath(`/fr/carrieres/${d.slug}`);
    revalidateTag("admin:job-offers-stale", "default");
    if (existing?.slug && existing.slug !== d.slug) {
      revalidatePath(`/fr/carrieres/${existing.slug}`);
    }
    await compterOffresSansLieu(offreEstMissionFreelance).catch(() => null);
    // Google Indexing API : lire l'état d'AVANT. Une offre qui était publiée et indexable et
    // qui ne l'est plus (tier abaissé, dépubliée) ou dont l'adresse change reçoit URL_DELETED
    // (sinon Google garde une annonce périmée). Éteint (`GOOGLE_INDEXING_API_ENABLED`) = rien en file.
    const slugChange = Boolean(existing?.slug && existing.slug !== d.slug);
    const etaitIndexable = Boolean(existing?.status && isJobOfferIndexable(existing));
    const estIndexable = d.status === "published" && isJobOfferIndexable(offer);
    if (slugChange && etaitIndexable && existing?.slug) pingOfferIndexing(existing.slug, "delete");
    if (d.status === "published") {
      if (etaitIndexable && !estIndexable && !slugChange) pingOfferIndexing(d.slug, "delete");
      else {
        const freelance = await offreEstMissionFreelance(offer);
        pingOfferIndexing(
          d.slug,
          "publish",
          offer,
          !offreAUnLieu(offer, { formateurFreelance: freelance }),
        );
      }
    } else if (d.status === "archived") pingOfferIndexing(d.slug, "delete");
    else if (etaitIndexable && !slugChange) pingOfferIndexing(d.slug, "delete");
    return { ok: true, id: offer.id, created };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "internal";
    if (msg.includes("Unique") || msg.includes("unique")) {
      return { ok: false, error: "Slug déjà utilisé.", champ: "slug" };
    }
    return { ok: false, error: "Erreur interne." };
  }
}

// ============================================================
// archive (soft) / setFilled / clone / hard-delete
// ============================================================

const idSchema = z.object({ id: z.string().uuid() });
export type JobOfferActionState = { ok: true; id?: string } | { ok: false; error: string };

export async function archiveJobOfferAction(
  _prev: JobOfferActionState,
  formData: FormData,
): Promise<JobOfferActionState> {
  let session;
  try {
    session = await requireAdminWrite();
  } catch {
    return { ok: false, error: "Permission insuffisante." };
  }
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { ok: false, error: "ID invalide." };

  const [archived] = await prisma.$transaction([
    prisma.jobOffer.update({
      where: { id: parsed.data.id },
      data: { status: "archived" },
    }),
    prisma.activityLog.create({
      data: {
        adminUserId: session.userId,
        action: "joboffer.archived",
        targetType: "job_offer",
        targetId: parsed.data.id,
        ipAddress: await getClientIp(),
      },
    }),
  ]);
  revalidatePath(adminPath("fr", "offres-emploi"));
  revalidatePath("/fr/carrieres");
  revalidateTag("admin:job-offers-stale", "default");
  await compterOffresSansLieu(offreEstMissionFreelance).catch(() => null);
  if (archived?.slug) {
    revalidatePath(`/fr/carrieres/${archived.slug}`);
    pingOfferIndexing(archived.slug, "delete");
  }
  return { ok: true };
}

/** Marque l'offre « pourvue » → noindex au rendu + retrait sitemap + ping delete. */
export async function setJobOfferFilledAction(
  _prev: JobOfferActionState,
  formData: FormData,
): Promise<JobOfferActionState> {
  let session;
  try {
    session = await requireAdminWrite();
  } catch {
    return { ok: false, error: "Permission insuffisante." };
  }
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { ok: false, error: "ID invalide." };

  const offer = await prisma.jobOffer.update({
    where: { id: parsed.data.id },
    data: { filledAt: new Date() },
  });
  await prisma.activityLog.create({
    data: {
      adminUserId: session.userId,
      action: "joboffer.filled",
      targetType: "job_offer",
      targetId: parsed.data.id,
      ipAddress: await getClientIp(),
    },
  });
  revalidatePath(adminPath("fr", "offres-emploi"));
  revalidatePath("/fr/carrieres");
  revalidatePath(`/fr/carrieres/${offer.slug}`);
  revalidateTag("admin:job-offers-stale", "default");
  await compterOffresSansLieu(offreEstMissionFreelance).catch(() => null);
  pingOfferIndexing(offer.slug, "delete");
  return { ok: true };
}

/**
 * Republie une offre TOUJOURS OUVERTE : `publishedAt = maintenant` → le
 * `datePosted` du JSON-LD (publishedAt ?? datePosted, cf. job-posting.ts) et le
 * `lastmod` sitemap (updatedAt) suivent, puis ping IndexNow + Google Indexing.
 *
 * ⚠️ Republication = geste HUMAIN : à cliquer uniquement si l'offre est
 * réellement toujours ouverte (idéalement après relecture/retouche du texte).
 * Google sanctionne les dates rafraîchies artificiellement — c'est pour ça
 * qu'aucun cron ne fait ce geste à notre place (il ne fait que le rappeler).
 */
export async function republishJobOfferAction(
  _prev: JobOfferActionState,
  formData: FormData,
): Promise<JobOfferActionState> {
  let session;
  try {
    session = await requireAdminWrite();
  } catch {
    return { ok: false, error: "Permission insuffisante." };
  }
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { ok: false, error: "ID invalide." };

  const existing = await prisma.jobOffer.findUnique({ where: { id: parsed.data.id } });
  if (!existing) return { ok: false, error: "Offre introuvable." };
  if (existing.status !== "published" || existing.filledAt) {
    return { ok: false, error: "Seule une offre publiée et non pourvue peut être republiée." };
  }
  if (existing.validThrough && existing.validThrough.getTime() < Date.now()) {
    return {
      ok: false,
      error: "Offre expirée (date de fin passée) — modifier la date de fin avant de republier.",
    };
  }

  const [offer] = await prisma.$transaction([
    prisma.jobOffer.update({
      where: { id: parsed.data.id },
      data: { publishedAt: new Date() },
    }),
    prisma.activityLog.create({
      data: {
        adminUserId: session.userId,
        action: "joboffer.republished",
        targetType: "job_offer",
        targetId: parsed.data.id,
        ipAddress: await getClientIp(),
      },
    }),
  ]);
  revalidatePath(adminPath("fr", "offres-emploi"));
  revalidatePath("/fr/carrieres");
  revalidatePath(`/fr/carrieres/${offer.slug}`);
  // Pastille sidebar « offres à republier » — recompte immédiat.
  revalidateTag("admin:job-offers-stale", "default");
  const freelance = await offreEstMissionFreelance(offer);
  pingOfferIndexing(
    offer.slug,
    "publish",
    offer,
    !offreAUnLieu(offer, { formateurFreelance: freelance }),
  );
  return { ok: true, id: offer.id };
}

/** Duplique une offre (statut draft, slug suffixé) pour des postes similaires. */
export async function cloneJobOfferAction(
  _prev: JobOfferActionState,
  formData: FormData,
): Promise<JobOfferActionState> {
  let session;
  try {
    session = await requireAdminWrite();
  } catch {
    return { ok: false, error: "Permission insuffisante." };
  }
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { ok: false, error: "ID invalide." };

  const src = await prisma.jobOffer.findUnique({
    where: { id: parsed.data.id },
  });
  if (!src) return { ok: false, error: "Offre introuvable." };

  // slug unique : suffixe -copie, -copie-2, …
  let newSlug = `${src.slug}-copie`.slice(0, 180);
  for (let i = 2; await prisma.jobOffer.findUnique({ where: { slug: newSlug } }); i++) {
    newSlug = `${src.slug}-copie-${i}`.slice(0, 180);
  }

  const {
    id: _id,
    slug: _slug,
    createdAt: _c,
    updatedAt: _u,
    publishedAt: _p,
    filledAt: _f,
    viewCount: _v,
    bodyJsonFr: _bjf,
    bodyJsonEn: _bje,
    screeningQuestions: _sq,
    perks: _pk,
    jobLocations: _jl,
    ...rest
  } = src;
  const clone = await prisma.jobOffer.create({
    data: {
      ...rest,
      slug: newSlug,
      titleFr: `${src.titleFr} (copie)`,
      titleEn: `${src.titleEn} (copy)`,
      status: "draft",
      publishedAt: null,
      filledAt: null,
      viewCount: 0,
      ...(src.bodyJsonFr != null ? { bodyJsonFr: src.bodyJsonFr as Prisma.InputJsonValue } : {}),
      ...(src.bodyJsonEn != null ? { bodyJsonEn: src.bodyJsonEn as Prisma.InputJsonValue } : {}),
      ...(src.screeningQuestions != null
        ? {
            screeningQuestions: src.screeningQuestions as Prisma.InputJsonValue,
          }
        : {}),
      ...(src.perks != null ? { perks: src.perks as Prisma.InputJsonValue } : {}),
      ...(src.jobLocations != null
        ? { jobLocations: src.jobLocations as Prisma.InputJsonValue }
        : {}),
    },
  });
  await prisma.activityLog.create({
    data: {
      adminUserId: session.userId,
      action: "joboffer.cloned",
      targetType: "job_offer",
      targetId: clone.id,
      ipAddress: await getClientIp(),
    },
  });
  revalidatePath(adminPath("fr", "offres-emploi"));
  return { ok: true, id: clone.id };
}

/**
 * Suppression d'une OFFRE (super_admin) — **et d'elle seule**.
 *
 * 🔴 CETTE ACTION DETRUISAIT LES DOSSIERS DES PERSONNES RECRUTEES.
 *
 * Elle purgeait les CV des candidatures sur disque, puis supprimait l'offre en
 * laissant le `ON DELETE CASCADE` emporter les lignes. Or la purge automatique
 * epargne explicitement les candidatures `hired` — decision D4 de Will, livree
 * par la PR #952, et verrouillee par une garde dediee.
 *
 * 🔑 La protection existait donc a un endroit et manquait a son jumeau, et la
 * garde ne pouvait pas le voir : elle ne balaie que le worker de purge.
 * Supprimer une offre effacait la trace des personnes recrutees par elle —
 * silencieusement, et sans qu'aucun rouge ne se leve.
 *
 * Depuis la migration `20260904010000_candidature_sans_offre`, la contrainte
 * est `ON DELETE SET NULL` : la candidature survit a son offre, et
 * `offerTitleSnap` — fige a la soumission — continue de dire pour quel poste
 * elle a ete deposee.
 *
 * ⚠️ ON NE PURGE DONC PLUS LES CV. Les supprimer laisserait des dossiers
 * vivants pointant vers des fichiers absents : la pire des deux moities.
 *
 * ⚠️ Ce n'est PAS le droit a l'effacement. Effacer la trace d'une PERSONNE se
 * fait par `candidature-rgpd.ts`, qui sait ce qu'il detruit et le journalise
 * comme tel. Supprimer une offre est un geste editorial.
 */
export async function deleteJobOfferAction(
  _prev: JobOfferActionState,
  formData: FormData,
): Promise<JobOfferActionState> {
  let session;
  try {
    session = await requireSuperAdmin();
  } catch {
    return { ok: false, error: "Réservé au super-administrateur." };
  }
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { ok: false, error: "ID invalide." };

  const offer = await prisma.jobOffer.findUnique({
    where: { id: parsed.data.id },
    select: { slug: true, _count: { select: { applications: true } } },
  });
  if (!offer) return { ok: false, error: "Offre introuvable." };

  // Les candidatures SURVIVENT (`ON DELETE SET NULL`). On compte ce qui est
  // detache pour l'ecrire au journal : « l'offre a disparu » et « onze dossiers
  // ont perdu leur offre » ne se lisent pas pareil six mois plus tard.
  const detachees = offer._count.applications;
  await prisma.jobOffer.delete({ where: { id: parsed.data.id } });
  await prisma.activityLog.create({
    data: {
      adminUserId: session.userId,
      action: "joboffer.deleted",
      targetType: "job_offer",
      targetId: parsed.data.id,
      changes: { candidaturesDetachees: detachees },
      ipAddress: await getClientIp(),
    },
  });
  revalidatePath(adminPath("fr", "offres-emploi"));
  revalidatePath("/fr/carrieres");
  revalidatePath(`/fr/carrieres/${offer.slug}`);
  revalidateTag("admin:job-offers-stale", "default");
  await compterOffresSansLieu(offreEstMissionFreelance).catch(() => null);
  pingOfferIndexing(offer.slug, "delete");
  return { ok: true };
}
