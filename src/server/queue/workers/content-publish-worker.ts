/**
 * Content Generator — Publish worker (§ 14.1 master prompt v1.7).
 *
 * Pick depuis queue `content-publish` les jobs déclenchés par les actions
 * `promoteToTier1()` ou `approveReview()` quand la review est approuvée.
 *
 * Pipeline :
 *  1. Lookup ContentGenJob + ReviewQueue
 *  2. Récupère outputJsonRaw du job (sortie generator)
 *  3. Insert/Update Article DB :
 *     - status: published
 *     - indexationTier: tier_1_indexable systématique (audit indexation 2026-06-17 —
 *       tout contenu publié = indexable ; protégé du demote via promotedAt)
 *     - generatedByJobId = job.id
 *     - quality scores copiés depuis job
 *     - JSON-LD wired : NewsArticle si blog_from_rss, Article sinon
 *     - searchIntent + isNews + newsSourceUrl/Name si applicable
 *  4. Insert ArticleTranslation FR (locale, title, slug, body, bodyJson, bodyText)
 *  5. Enqueue IndexNow ping pour l'URL publique
 *  6. revalidatePath() côté Next 16
 *  7. ContentGenJob.outputBlogPostId = article.id
 *
 * En cas d'erreur Prisma (slug duplicate, FK manquant), le worker log + fail
 * mais ne re-publie pas → action manuelle nécessaire.
 */

// Fix 2026-08-15 (D3 audit e2e) — DelayedError : contrat BullMQ v5 (^5.76.5)
// après un `job.moveToDelayed(ts, job.token)` manuel. Sans ce throw, le worker
// tentait de COMPLÉTER un job dont il avait rendu le lock → erreurs « job not
// in active state » (cf. bullmq/dist/esm/classes/worker.js : DelayedError est
// intercepté et n'émet PAS l'event `failed`).
import { normaliserNomMarqueDansSortie } from "@/server/content-gen/nom-marque-com";
import { estEssaiPlan2027 } from "@/server/content-gen/plan-365/marqueur-essai";
import type { ContentGenJobStatus } from "../../../../prisma/generated/client";
import { motCleDuJob } from "@/server/content-gen/queue/mot-cle-du-job";
import { CLE_FORCAGE_SOUS_SEUIL } from "@/server/content-gen/quality/forcage-sous-seuil";
import {
  doubleConditionPlan365Verifiee,
  verifierConditionsAvantPorte,
  verifierPreuveDesFaits,
  verifierPlanAllume,
  verifierPorteSansTolerance,
  verifierPorteToutEvalue,
} from "@/server/content-gen/plan-365/publication-auto";
import { planAllumePourPublicationIo } from "@/server/content-gen/plan-365/plan-365-io";
import { doubleConditionArticleVerifiee } from "@/server/content-gen/quality/double-condition-article";
import { marqueRelectureObligatoire } from "@/server/content-gen/quality/marque-relecture";
import {
  relectureChaineExigee,
  sortieDeLaChaine,
  type PolitiquesChaineAuto,
} from "@/server/content-gen/quality/chaine-sans-relecture";
import { retenueSansRelecture } from "@/server/content-gen/quality/phrases-sans-preuve-publication";
import { adresseFinale, refusDePublication } from "@/server/content-gen/publication/adresse-finale";
import { messageRefusNonForcable } from "@/server/content-gen/quality/refus-non-forcables";
import { ligneNotesForme } from "@/server/content-gen/porte-qualite/decision-unique";
import { estApprobationForcee } from "@/server/content-gen/approbation-forcee";
import { adresseEstPrise } from "@/server/content-gen/publication/adresse-prise";
import {
  MESSAGE_QUARANTAINE,
  PREFIXE_RETENUE_DOUBLON,
} from "@/server/content-gen/publication/motifs-retenue";
import { derogationEnBase } from "@/server/content-gen/publication/derogation-totale";
import { refusFaitDementi } from "@/server/content-gen/faits-dementis";
import { appliquerPointFinalPorte } from "@/server/content-gen/porte-qualite-point-final-io";
import {
  declarerIntentionReelle,
  libelleDeclaration,
  libererIntentionReelle,
} from "@/server/content-gen/porte-qualite-contexte-reel-io";
import { preparerSortiePourPorte } from "@/server/content-gen/porte-qualite/a-blanc";
import { motClePourPorte } from "@/server/content-gen/porte-qualite/preparer-sortie";
import { getCatalogue } from "@/server/content-gen/links/internal-link-catalog";
import { appliquerSeoAvantPublication } from "@/server/content-gen/quality/seo-avant-publication-io";
import { appliquerFaitsAvantPublication } from "@/server/content-gen/quality/faits-avant-publication-io";
import {
  chercherDoublonSujet,
  chercherVoisinHorsBlog,
  estJobDuPlan,
} from "@/server/content-gen/plan-365/controle-doublon-io";
import { motifEcarteDoublon } from "@/server/content-gen/quality/garde-doublon-sujet";
import { exigeRelectureHumaine } from "@/server/content-gen/quality/relecture-journee-ia";
import { analyserArticleCas } from "@/server/content-gen/quality/controle-cas";
import { publicationSansPreuveFactCheck } from "@/server/content-gen/fact-check/fact-check-claude-drapeau";
import {
  blogSansRelectureHumaine,
  type PolitiquesBlogAuto,
} from "@/server/content-gen/quality/publication-auto-blog";
import { DELAI_REPORT_PANNE_MS } from "@/server/content-gen/fact-check/preuve-en-panne";
import { preuveFactCheckEnPanne } from "@/server/content-gen/fact-check/preuve-en-panne-io";
import { Queue, Worker, DelayedError, type Job } from "bullmq";
import { reporterPourCoupeCircuit } from "./lib-pause-coupe-circuit";
import { lirePlafondPublicationEnv, plafondPublicationFixe } from "./plafond-publication-env";
import { prisma } from "@/lib/prisma";
import { JobAnnuleError } from "@/server/queue/lib/annulation-job";
import { redis } from "@/lib/redis";
import { slugify } from "@/lib/slug";
import { enrichOutputWithNewsArticleJsonLd } from "@/server/content-gen/generators/blog-from-rss";
import { ETIQUETTE_COMPTEURS } from "@/features/console-contenus/compteurs-donnees";
import { revalidateContent } from "@/server/content-gen/shared/revalidate-content";
import { refreshCityCoverageForSlug } from "@/server/content-gen/cities/city-universe-sync";
import { enqueueIndexingForTier1 } from "@/server/content-gen/indexing/enqueue";
// Fix 2026-08-15 (D8) — chemin canonique de l'article (guides/actualites/blog)
// partagé avec le ping indexing : un guide revalidé sous /fr/blog/guide-… (308)
// ne rafraîchissait jamais la vraie page /fr/guides/….
import { buildArticlePath } from "@/server/content-gen/indexing/url-builder";
// Fix 2026-08-15 — options par défaut des files créées à la volée (retries +
// backoff + retention), cf. module partagé job-options.
import { CONTENT_GEN_JOB_OPTIONS } from "@/server/content-gen/queue/job-options";
import { logStep, logStepError } from "@/server/content-gen/shared/generation-log";
import {
  readContentGenConfig,
  readContentGenConfigStricte,
} from "@/server/actions/content-gen/_settings";
import { formuleRefuseeEstBloquante } from "@/server/content-gen/brand/formules-refusees";
import { readKillSwitchFailSafe } from "@/server/content-gen/config-store";
import {
  relectureExigeeParOrigine,
  relectureObligatoire,
  tierNaissancePublication,
  type PolitiquesRelecture,
} from "@/server/content-gen/quality/relecture-obligatoire";
import { sendTelegram } from "@/lib/telegram";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
// B.4 P1.5 — Traçabilite provenance LLM (AI Act art. 50).
import { logProvenance, hashPrompt } from "@/server/content-gen/provenance/provenance-logger";
// V-09 P6 2026-05-22 — Couche 4 dedup : embedding OpenAI text-embedding-3-large.
// Best-effort post-publish, fire-and-forget. Gate sur OPENAI_EMBEDDINGS_ENABLED.
import { persistArticleEmbedding } from "@/server/content-gen/dedup/persist-article-embedding";
// Sprint External Links Database 2026-05-22 — Validation post-publish (≥ 2 liens
// externes + détection hallucinations URL hors catalogue) + tracking usage.
import { trackExternalLinksUsage, detectHallucinations } from "@/data/external-links/helpers";
// Chantier 2026-06-22 — persistance des citations structurées (ExternalReference +
// ContentCitation) lues par le bloc public « Sources & méthodologie » + JSON-LD isBasedOn.
import { persistArticleCitations } from "@/server/content-gen/links/persist-citations";
// Chantier perfection 2026-06-22 — gate de complétude qualité avant publication.
import { validateDataQuality } from "@/server/content-gen/quality/data-quality-gate";
import { compterSourcesPourPorte } from "@/server/content-gen/quality/compter-sources";
import { nettoyerChampsGeneres } from "@/server/content-gen/shared/signature-et-marque";
// Audit 24/10/2026 (lot L2) — doctrine de surface rejouée à la publication +
// garde fact-check à trois états (passer / non vérifié / quarantaine).
import {
  controlerSurfacePublication,
  decisionGardeFactCheck,
  resumerViolations,
} from "@/server/content-gen/quality/barrieres-publication";
import {
  couperMetaDescription,
  preparerMetas,
  titreEnMetaTitre,
} from "@/server/content-gen/quality/metas-publication";
import { articleRegenerable } from "@/server/content-gen/lib/article-regenerable";
import { refreshArticleIdDe } from "@/server/content-gen/lib/refresh";
import { sansCopieFaqArticles } from "@/server/content-gen/copie-faq-articles";
import { lireMetasPrises } from "@/server/content-gen/quality/metas-publication-io";
import { financementPublicAutoriseAujourdhui } from "@/server/content-gen/quality/doctrine-check";
// F122 — photos Unsplash intercalées dans le corps (best-effort, crédit photographe).
import { injectBodyImages } from "@/server/content-gen/images/inject-body-images";
import { photoALaPublication } from "@/server/content-gen/images/photo-a-la-publication";
import { reinsererPhotosAnciennes } from "@/server/content-gen/images/reinserer-photos-refresh";
import { heroPhotosActif } from "@/server/content-gen/images/interrupteur-photos";
// Refonte 2026-06-22 — liens internes profonds article->article (best-effort).
import { injectDeepArticleLinks } from "@/server/content-gen/links/inject-deep-links";
// Sprint Final P1-14 — Release global keyword lock Redis (Fl-08 multi-campagnes).
import {
  BARRIERE_RESSEMBLANCE_MAX,
  BLOG_SITEMAP_MIN_QUALITY_SCORE,
  tierEffectifArticle,
  type IndexationTierDb,
} from "@/lib/seo/indexabilite-article";
import { releaseKeywordLock } from "@/server/content-gen/lib/keyword-lock";
import {
  refreshRenommeLeSlug,
  resolveNewArticleSlug,
  slugAsciiArticle,
} from "@/server/content-gen/lib/new-article-slug";
import { resolveCategoryIdForSector } from "@/server/content-gen/lib/category-mapper";
// SSOT slug-history 2026-06-25 — toute mutation de slug (publish ET refresh)
// passe par ce helper idempotent pour garantir le 301 (au lieu d'un 404) sur
// l'ancienne URL indexée. Cf. fiabilité publication P1.
import { recordSlugChange } from "@/server/content-gen/slug-history";

const QUEUE_NAME = "content-publish";

let factCheckQueue: Queue | null = null;
function getFactCheckQueue(): Queue {
  if (factCheckQueue) return factCheckQueue;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set");
  factCheckQueue = new Queue("content-fact-check", {
    connection: { url: redisUrl },
    // Fix 2026-08-15 — sans defaultJobOptions, cette file ad-hoc héritait du
    // défaut BullMQ (1 tentative, pas de retention bornée).
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  return factCheckQueue;
}

export interface PublishJobPayload {
  readonly reviewQueueId: string;
  readonly promoteToTier1: boolean;
  /** C52 « Approuver quand même » : la porte qualité est ignorée (jamais sans approbation humaine). */
  readonly forcer?: boolean;
  /**
   * « Publier quand même » : plus aucun contrôle de CONTENU ne retient. Honoré seulement avec
   * `forcer` ET la trace de dérogation en base (`derogationEnBase`).
   */
  readonly derogationTotale?: boolean;
}

let qaExtractQueue: Queue | null = null;
function getQaExtractQueue(): Queue {
  if (qaExtractQueue) return qaExtractQueue;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set");
  qaExtractQueue = new Queue("content-qa-extract", {
    connection: { url: redisUrl },
    // Fix 2026-08-15 — idem fact-check : retries + backoff + retention alignés.
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  return qaExtractQueue;
}

// slugify importé depuis @/lib/slug (SSOT V-10 2026-05-22).
// Anciennement défini inline ici avec maxLen 80 — comportement identique préservé.

// P1.5 QW-2 — Google Scaled Content Policy + AI Act compliance.
// MAX_PUBLISH_PER_DAY : cap journalier publications. Env override possible.
// Drip window : 8h-22h CET (Europe/Paris). Publie uniquement pendant les
// heures ouvrées → signal humain, réduit risque HCU Google.
//
// Rampe progressive si env var non définie. Relevée 2026-07-02 (décision Will —
// ancien objectif de volume, NEUTRALISÉ par la porte qualité Q11 : le plafond de sécurité
// de la porte prend le minimum de ces limites et ce n'est qu'une LIMITE HAUTE, jamais une cible) : plancher 150/jour dès le départ pour ne PAS
// bloquer la montée en charge, puis 300 puis 1000. L'ancien plancher à 30/jour
// bottleneckait la publication (file « À relire » qui s'accumulait).
// Paliers basés sur le volume d'articles publiés cumulés :
//   < 1000 articles publiés → cap 150/jour (support ~100/jour + marge de drainage)
//   < 5000 articles publiés → cap 300/jour
//   ≥ 5000 articles publiés → cap 1000/jour
// Override explicite : env MAX_PUBLISH_PER_DAY et ContentGenConfig (console) ; la plus basse gagne.
async function getEffectivePublishCap(): Promise<number> {
  const envCap = lirePlafondPublicationEnv(process.env.MAX_PUBLISH_PER_DAY);
  const dbCap = await readContentGenConfig<unknown>("MAX_PUBLISH_PER_DAY", 0);
  const fixe = plafondPublicationFixe(envCap, dbCap);
  if (fixe !== null) return fixe;
  const totalPublished = await prisma.article.count({ where: { status: "published" } });
  if (totalPublished < 1000) return 150;
  if (totalPublished < 5000) return 300;
  return 1000;
}

const DRIP_HOUR_START_CET = 8;
const DRIP_HOUR_END_CET = 22;

function getCetHour(): number {
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "numeric",
    hour12: false,
  }).formatToParts(new Date());
  return parseInt(parts.find((p) => p.type === "hour")?.value ?? "0", 10);
}

/** Absolute timestamp (ms epoch) for the next 8h CET drip window start. */
function msUntilDripStart(): number {
  const now = new Date();
  const cetHour = getCetHour();
  const hoursUntil =
    cetHour < DRIP_HOUR_START_CET
      ? DRIP_HOUR_START_CET - cetHour
      : 24 - cetHour + DRIP_HOUR_START_CET;
  return now.getTime() + hoursUntil * 60 * 60 * 1000;
}

/**
 * Fix 2026-08-15 (D4 audit e2e) — rend le slot du cap journalier.
 *
 * Symptôme : le compteur Redis `axion:pub:<jour>` était INCRémenté AVANT de
 * savoir si la publication aurait lieu, et seul le dépassement de cap faisait
 * DECR. Tous les autres chemins de sortie sans publication (revue non
 * approuvée, quarantaine fact-check, quality gate, skip idempotent, throw
 * quelconque) consommaient un slot À VIDE → le cap (150/j) pouvait être mangé
 * par des rejeux/échecs sans qu'aucun article ne sorte.
 *
 * Best-effort : un échec du DECR ne doit pas masquer l'issue du pipeline —
 * dans le pire cas le compteur sur-compte (comportement d'avant le fix).
 */
async function releaseDailySlot(redisKey: string): Promise<void> {
  try {
    await redis.decr(redisKey);
  } catch (err) {
    console.warn(
      `[publish] releaseDailySlot failed for ${redisKey} (le cap sur-comptera d'un slot):`,
      err instanceof Error ? err.message : String(err),
    );
  }
}

/** État partagé gates → pipeline : `published` bascule à true UNE SEULE FOIS,
 *  juste après le commit de la transaction Article (Fix 2026-08-15 D4). */
interface PublishState {
  published: boolean;
}

/** Fiche approuvée par une personne (`reviewedBy` posé par la console) et toujours approuvée. */
async function estApprouveeParUnHumain(reviewQueueId: string): Promise<boolean> {
  const fiche = await prisma.reviewQueue.findUnique({ where: { id: reviewQueueId } });
  return !!fiche?.reviewedBy && (fiche.status === "approved" || fiche.status === "promoted_t1");
}

async function runPublishPipeline(job: Job<PublishJobPayload>): Promise<void> {
  const { reviewQueueId } = job.data;

  // Audit 2026-05-15 P1-8 — kill-switch hard-gate avant publish
  // (publish a un blast radius le plus élevé : Article inséré + IndexNow + ISR
  // revalidate + fact-check enqueue. Pause Will doit l'arrêter immédiatement).
  const killSwitch = await readKillSwitchFailSafe();
  if (killSwitch.active) {
    console.log(`[content-publish-worker] kill switch active, report review ${reviewQueueId}`);
    // Constat 4 : report 15 min sans compter d'essai (une erreur épuisait les 5 essais).
    return reporterPourCoupeCircuit(job);
  }

  // P1.5 QW-2 — Drip window check (8h-22h CET, Europe/Paris).
  // Hors fenêtre → job retardé au prochain 8h CET. Signal publication humain.
  // F137 (décision de Will du 19/12/2026) : un article approuvé par une personne part tout de suite,
  // de jour comme de nuit. Le plafond du jour et la porte qualité s'appliquent toujours.
  const cetHour = getCetHour();
  const horsFenetre = cetHour < DRIP_HOUR_START_CET || cetHour >= DRIP_HOUR_END_CET;
  if (horsFenetre && !(await estApprouveeParUnHumain(reviewQueueId))) {
    const nextWindowTs = msUntilDripStart();
    console.log(
      JSON.stringify({
        event: "publish_throttled",
        reason: "out_of_window",
        cetHour,
        nextRetry: new Date(nextWindowTs).toISOString(),
        reviewQueueId,
      }),
    );
    await job.moveToDelayed(nextWindowTs, job.token);
    // Fix 2026-08-15 (D3) — contrat BullMQ v5 : après un moveToDelayed manuel,
    // le processor DOIT lever DelayedError. Le `return` nu d'avant faisait
    // croire au worker que le job était terminé alors que son lock avait été
    // rendu → « job not in active state ». DelayedError est intercepté par
    // BullMQ (worker.js) : PAS d'event `failed`, pas de Sentry/Telegram.
    throw new DelayedError();
  }

  // P0-4 — Daily cap check atomique via Redis INCR (P1.5 QW-2).
  // Remplace l'ancien prisma.article.count() séquentiel (race condition possible
  // avec concurrency=3 : 3 workers pouvaient lire publishedToday=29 simultanément
  // et tous publier, dépassant le cap). Redis INCR est atomique : un seul worker
  // peut décrocher le slot n°30, les autres obtiennent 31+ et reculez.
  // TTL calé sur minuit UTC pour auto-reset quotidien.
  const maxPublishPerDay = await getEffectivePublishCap();
  const today = new Date().toISOString().split("T")[0]; // "2026-05-21"
  const redisKey = `axion:pub:${today}`;
  const countAfterIncr = await redis.incr(redisKey);
  if (countAfterIncr === 1) {
    // Premier incr du jour : poser le TTL jusqu'à minuit UTC
    const now = new Date();
    const midnight = new Date(now);
    midnight.setUTCHours(24, 0, 0, 0);
    const ttl = Math.floor((midnight.getTime() - now.getTime()) / 1000);
    await redis.expire(redisKey, ttl);
  }
  if (countAfterIncr > maxPublishPerDay) {
    // Annuler l'incr pour ne pas fausser le compteur (ce job ne publiera pas)
    await redis.decr(redisKey);
    const nextWindowTs = msUntilDripStart();
    console.log(
      JSON.stringify({
        event: "publish_throttled",
        reason: "max_daily",
        countAfterIncr: countAfterIncr - 1,
        cap: maxPublishPerDay,
        nextRetry: new Date(nextWindowTs).toISOString(),
        reviewQueueId,
      }),
    );
    await job.moveToDelayed(nextWindowTs, job.token);
    // Fix 2026-08-15 (D3) — même contrat que la fenêtre drip ci-dessus.
    // NB : le DECR a déjà été fait juste au-dessus (ce chemin n'entre pas
    // dans le try/finally D4 ci-dessous, pas de double-DECR possible).
    throw new DelayedError();
  }

  // Fix 2026-08-15 (D4) — le slot journalier est acquis (INCR ci-dessus) : à
  // partir d'ici, TOUT chemin qui ne publie pas (early-return métier OU throw)
  // doit le rendre, sinon le cap est consommé à vide. Le flag `published` est
  // posé par executePublishPipeline juste après le commit de la transaction
  // Article — les étapes best-effort post-publication (fact-check, revalidate,
  // pings) qui échoueraient ensuite ne rendent PAS le slot : un article a bien
  // été publié.
  const publishState: PublishState = { published: false };
  try {
    await executePublishPipeline(job, publishState);
  } finally {
    if (!publishState.published) {
      await releaseDailySlot(redisKey);
    }
  }
}

/**
 * Cœur du pipeline de publication, extrait de `runPublishPipeline` (Fix
 * 2026-08-15 D4) pour que l'acquisition/restitution du slot journalier vive
 * dans un try/finally unique. Aucune logique métier modifiée par l'extraction.
 */
async function executePublishPipeline(
  job: Job<PublishJobPayload>,
  publishState: PublishState,
): Promise<void> {
  const { reviewQueueId, promoteToTier1 } = job.data;

  const review = await prisma.reviewQueue.findUnique({
    where: { id: reviewQueueId },
    include: { job: true },
  });
  if (!review) throw new Error(`ReviewQueue ${reviewQueueId} not found`);
  if (review.status !== "approved" && review.status !== "promoted_t1") {
    console.warn(`[publish] review ${reviewQueueId} not approved (status=${review.status}), skip`);
    return;
  }

  const cgJob = review.job;
  const forcee = estApprobationForcee({
    forcer: job.data.forcer ?? null,
    reviewedBy: review.reviewedBy,
  });
  // Jamais sur la seule donnée du job. Lu AVANT toute retouche de la sortie (empreinte du texte).
  const derogation =
    forcee &&
    job.data.derogationTotale === true &&
    (await derogationEnBase(prisma, {
      id: reviewQueueId,
      reviewedBy: review.reviewedBy,
      reviewedAt: review.reviewedAt,
      reviewNotes: review.reviewNotes,
      sortie: cgJob.outputJsonRaw,
    }));
  const passeOutre = async (quoi: string): Promise<void> => {
    await logStep(cgJob.id, "publish", `Publié quand même (dérogation) : ${quoi}`, {
      avertissement: true,
      derogation_totale: true,
    });
  };

  // #1 2026-06-14 + P0-3 2026-06-15 — Idempotence remontée AVANT le gate
  // fact-check. Si un Article a déjà été créé pour ce job (re-publish / retry
  // BullMQ après échec post-insert, ou re-approbation), la publication a DÉJÀ eu
  // lieu : on l'utilise (a) pour court-circuiter le gate fact-check (sinon un
  // re-publish d'un job déjà publié + fact-checké < seuil quarantinerait à tort
  // un article pourtant EN LIGNE), (b) pour le marquage idempotent "published"
  // plus bas. Lecture seule, sûre.
  const existingArticle = await prisma.article.findFirst({
    where: { generatedByJobId: cgJob.id },
    select: {
      id: true,
      indexationTier: true,
      status: true,
      qualityScore: true,
      plagiarismScore: true,
      publishedAt: true,
      translations: { where: { locale: "fr" }, take: 1, select: { slug: true } },
    },
  });

  // Approbation d'une PERSONNE arrêtée par un doublon : rien n'est rejeté, la fiche revient « à
  // relire » avec le motif, pour qu'elle puisse ensuite choisir « Publier quand même ».
  const rendreARelire = async (cause: string): Promise<void> => {
    const motif = `${PREFIXE_RETENUE_DOUBLON}${cause}`.slice(0, 500);
    if (
      !(await retenirJobSiInchange(cgJob, reviewQueueId, {
        status: "needs_review",
        errorMessage: motif,
      }))
    )
      return;
    await retirerFicheApprouvee(reviewQueueId, "pending", motif, ["approved", "promoted_t1"]);
    await prisma.reviewQueue.updateMany({
      where: { id: reviewQueueId, status: "pending" },
      data: { reviewedBy: null, reviewedAt: null, promotedToTier1At: null },
    });
  };

  // Rejet ferme du juge (quarantaine) : sa fiche n'existe que pour « Publier quand même ».
  if (!existingArticle && cgJob.status === "quarantined_critical" && !derogation) {
    await logStep(cgJob.id, "publish", `Publication refusée : ${MESSAGE_QUARANTAINE}`, {
      issue: "quarantaine",
      review_queue_id: reviewQueueId,
    });
    await retirerFicheApprouvee(reviewQueueId, "pending", `[quarantaine] ${MESSAGE_QUARANTAINE}`, [
      "approved",
      "promoted_t1",
    ]);
    return;
  }

  // Un job annulé ne se publie pas : sans article existant, l'annulation vaut refus, sauf
  // approbation humaine POSTÉRIEURE à l'annulation. La fiche reste visible et relançable
  // (`pending`, pas `rejected`). Les fiches `promoted_t1` d'un job annulé sont traitées de même.
  // `completedAt` nul : on ne peut pas dater l'annulation, donc aucune approbation ne compte comme
  // postérieure (les annulations écrivent désormais `completedAt`).
  const approuveApres =
    !!review.reviewedBy &&
    !!cgJob.completedAt &&
    !!review.reviewedAt &&
    review.reviewedAt > cgJob.completedAt;
  if (!existingArticle && cgJob.status === "cancelled" && !approuveApres) {
    await logStep(
      cgJob.id,
      "publish",
      "Job annulé : publication refusée (aucune approbation humaine postérieure à l'annulation)",
      { issue: "job_annule", review_queue_id: reviewQueueId },
    );
    await retirerFicheApprouvee(reviewQueueId, "pending", "[job annulé] publication refusée", [
      "approved",
      "promoted_t1",
    ]);
    return;
  }

  // Annulé puis relancé : le job est de nouveau en génération et la fiche garde l'ANCIEN texte.
  // Sans article, on ne publie que depuis un statut où la publication est légitime (tout sauf
  // les statuts « en cours de génération »). La fiche repasse `pending`, rien n'est publié.
  if (!existingArticle && STATUTS_JOB_EN_COURS.includes(cgJob.status)) {
    await logStep(
      cgJob.id,
      "publish",
      `Publication refusée : le job est de nouveau en cours (${cgJob.status}), le texte de la fiche est périmé`,
      { issue: "job_relance", statut: cgJob.status, review_queue_id: reviewQueueId },
    );
    await retirerFicheApprouvee(reviewQueueId, "pending", "[job relancé] publication refusée", [
      "approved",
      "promoted_t1",
    ]);
    return;
  }

  // Sprint A-suite P6 — Item 4. Gate factCheckScore avant publication.
  // Si le score fact-check est inférieur au seuil configuré, le job passe en
  // quarantined (non publié) avec un message explicite. Si factCheckScore est
  // null (fact-check pas encore run), le gate est ignoré (non-bloquant).
  //
  // P0-3 (audit content-gen 2026-06-15) — DESIGN. Le flux nominal est
  // POST-publish (décision Will 2026-06-14 « corriger en place plutôt que
  // désindexer » — cf. content-fact-check-worker). À la 1re publication
  // `factCheckScore` est null et ce gate est volontairement passif ; le score
  // est désormais aussi écrit sur ContentGenJob (observabilité + cohérence).
  // Le gate ne s'applique QUE tant que l'article n'existe pas encore
  // (`!existingArticle`) : il ne désindexe jamais un contenu déjà publié — ça,
  // c'est le rôle du fact-check post-publish (correction en place).
  interface FactCheckGateConfig {
    enabled: boolean;
    minScore: number;
  }
  const factCheckGate = await readContentGenConfig<FactCheckGateConfig>("factcheck_gate", {
    enabled: true,
    minScore: 40,
  });
  const decisionFactCheck = decisionGardeFactCheck({
    actif: factCheckGate.enabled,
    articleExiste: Boolean(existingArticle),
    score: cgJob.factCheckScore,
    seuil: factCheckGate.minScore,
  });
  if (decisionFactCheck === "non-verifie") {
    // Un score vide veut dire « non vérifié », pas « refusé » : on publie, le
    // fact-check post-publication corrige en place (décision Will 14/06/2026).
    await logStep(
      cgJob.id,
      "validation",
      "Fact-check : non vérifié à la publication (score vide)",
      {
        fact_check_score: null,
        fact_check_status: "non_verifie",
      },
    );
  }
  if (decisionFactCheck === "quarantaine" && !forcee) {
    const errMsg = `factcheck_score_below_threshold:${cgJob.factCheckScore}`;
    if (
      !(await retenirJobSiInchange(cgJob, reviewQueueId, {
        status: "quarantined_factcheck",
        errorMessage: errMsg,
        completedAt: new Date(),
      }))
    )
      return;
    await retirerFicheApprouvee(reviewQueueId, "pending", `[quarantaine fact-check] ${errMsg}`);
    captureWorkerError("publish", QUEUE_NAME, undefined, new Error(errMsg));
    console.log(
      JSON.stringify({
        event: "factcheck_gate_quarantine",
        jobId: cgJob.id,
        factCheckScore: cgJob.factCheckScore,
        minScore: factCheckGate.minScore,
      }),
    );
    return;
  }

  const output = cgJob.outputJsonRaw as Record<string, unknown> | null;
  if (!output) {
    throw new Error(`ContentGenJob ${cgJob.id} has no outputJsonRaw`);
  }
  // MIN-1 : « Axion-IA » seul devient « Axion-IA.com » (nouvelles générations ; jamais bloquant).
  normaliserNomMarqueDansSortie(output);

  // C44 : `chaine.relectureObligatoire` sans approbation d'une PERSONNE (`reviewedBy`) = aucune voie
  // ne publie. Garde placée avant tout réglage (politique « sans relecture », blog, plan 365, note).
  // Marque abîmée comprise : sur un article « à relire », seul `false` libère.
  // Seule exception, réglage de console éteint par défaut : article de la chaîne sans AUCUNE réserve.
  // Réglage lu maintenant, lecture impossible = éteint.
  const parChaine = sortieDeLaChaine(output);
  const relectureParMarque = async (): Promise<boolean> => {
    if (!marqueRelectureObligatoire(output)) return false;
    const lu = await readContentGenConfigStricte<PolitiquesChaineAuto>("policies", {});
    return relectureChaineExigee(output, lu.lecture === "ok" ? lu.valeur : null);
  };
  if (!existingArticle && !review.reviewedBy && (await relectureParMarque())) {
    const motif =
      "[relecture obligatoire] article marqué « à relire » à la rédaction : une personne doit l'approuver avant toute publication";
    await logStepError(cgJob.id, "validation", `Publication refusée : ${motif}`, {
      relecture_obligatoire_chaine: true,
    });
    if (
      !(await retenirJobSiInchange(cgJob, reviewQueueId, {
        status: "needs_review",
        errorMessage: "relecture_humaine_obligatoire",
      }))
    )
      return;
    await prisma.reviewQueue.update({
      where: { id: reviewQueueId },
      data: {
        status: "pending",
        reviewNotes: [review.reviewNotes?.slice(0, 500), motif].filter(Boolean).join("\n"),
      },
    });
    rafraichirPastillesConsole();
    return;
  }

  // Prix de la maison, financement (adresse publiée comprise), certification, texte caché : aucun
  // article n'est créé, quels que soient `reviewedBy` et « forcer », porte éteinte comprise.
  const retenirInterdit = async (interdit: string): Promise<void> => {
    await logStepError(cgJob.id, "validation", `Publication refusée : ${interdit}`, {
      interdit_non_forcable: true,
    });
    if (
      !(await retenirJobSiInchange(cgJob, reviewQueueId, {
        status: "needs_review",
        errorMessage: "interdit_non_forcable",
      }))
    )
      return;
    await prisma.reviewQueue.update({
      where: { id: reviewQueueId },
      data: {
        status: "pending",
        reviewNotes: [review.reviewNotes?.slice(0, 500), interdit].filter(Boolean).join("\n"),
      },
    });
    rafraichirPastillesConsole();
  };
  const interdit = existingArticle ? null : refusDePublication(cgJob);
  if (interdit) {
    if (!derogation) return retenirInterdit(interdit);
    await passeOutre(interdit);
  }

  // Audit 24/10/2026 (lot L2) — la doctrine de surface est REJOUÉE ici, sur le
  // JSON persisté, pour TOUS les chemins (juge, relecture humaine, actualités) :
  // titre, méta, slug, réponse directe, FAQ, point clé, avis d'expert, tags,
  // attributs alt/title et corps. Une faute dure ne se publie pas : le job
  // repasse en `needs_review` (et sa fiche en attente) avec la cause, sans rien
  // écrire d'autre. Le slot journalier est rendu par le `finally` de l'appelant.
  const toutesFautesSurface = controlerSurfacePublication(output, {
    actualite: cgJob.contentType === "blog_from_rss",
    financementPublicAutorise: financementPublicAutoriseAujourdhui(),
  });
  // C44 lot 2 : une formule refusée de TON (`formule-refusee:…`) est de la FORME : avertissement au
  // journal. Les promesses (« l'IA vous sauve ») et les formules chiffrées (« de 0 à 236
  // collaborateurs ») sont du FOND et retiennent, comme les interdits de doctrine (marque, droit, prix).
  const estFormuleDeTon = (code: string) =>
    code.startsWith("formule-refusee:") && !formuleRefuseeEstBloquante(code);
  const violationsSurface = toutesFautesSurface.filter((v) => !estFormuleDeTon(v.code));
  const formulesSurface = toutesFautesSurface.filter((v) => estFormuleDeTon(v.code));
  if (formulesSurface.length > 0 && !existingArticle) {
    await logStep(
      cgJob.id,
      "doctrine_check",
      `Avertissement : formule refusée (n'empêche pas la publication) : ${resumerViolations(formulesSurface)}`,
      { avertissement: true, formules: formulesSurface.map((v) => v.code) },
    );
  }
  // AUD-L7b : sans relecture humaine, un fait DÉMENTI retient la première publication (relecture,
  // rien de supprimé). Les approbations humaines sont refusées en amont (console et dépôt).
  const dementi =
    existingArticle || review.reviewedBy ? null : await refusFaitDementi(prisma, reviewQueueId);
  if (dementi) {
    const motif = `[fait démenti] publication retenue pour relecture. ${dementi}`.slice(0, 500);
    await logStepError(cgJob.id, "validation", motif, { issue: "fait_dementi" });
    if (
      !(await retenirJobSiInchange(cgJob, reviewQueueId, {
        status: "needs_review",
        errorMessage: "fait_dementi",
      }))
    )
      return;
    await prisma.reviewQueue.update({
      where: { id: reviewQueueId },
      data: { status: "pending", reviewNotes: motif },
    });
    rafraichirPastillesConsole();
    return;
  }
  // PR 5 — type soumis au fact-check Claude (drapeau allumé) : sans la preuve écrite par le
  // worker de génération, l'article n'est PAS publié (relecture). Drapeau éteint : inerte.
  // Une approbation HUMAINE (`reviewedBy` posé par la console) reste un feu vert délibéré.
  if (
    publicationSansPreuveFactCheck({
      contentType: cgJob.contentType,
      output,
      existingArticle: Boolean(existingArticle),
      reviewedBy: review.reviewedBy,
    })
  ) {
    // C44 lot 2 : preuve absente PAR PANNE (aucun verdict rendu) = report, pas de file humaine.
    // Un verdict avec réserves, ou une panne qui dure (> 6 h), retient comme avant.
    if (await preuveFactCheckEnPanne(cgJob)) {
      await logStep(
        cgJob.id,
        "validation",
        "Publication reportée : preuve du fact-check Claude absente (panne probable, aucun verdict rendu)",
        { fact_check_claude: "panne_report" },
      );
      await job.moveToDelayed(Date.now() + DELAI_REPORT_PANNE_MS, job.token);
      throw new DelayedError();
    }
    await logStepError(
      cgJob.id,
      "validation",
      "Publication refusée : fact-check par Claude non passé (article non vérifié)",
      { fact_check_claude: "absent" },
    );
    if (
      !(await retenirJobSiInchange(cgJob, reviewQueueId, {
        status: "needs_review",
        errorMessage: "fact_check_claude_non_passe",
      }))
    )
      return;
    await prisma.reviewQueue.update({
      where: { id: reviewQueueId },
      data: {
        status: "pending",
        reviewNotes: "[fact-check Claude] non passé : relecture humaine requise",
      },
    });
    rafraichirPastillesConsole();
    return;
  }
  // C2 (2026-11, « arrêter la publication faible ») : filet de dernière minute. Sans
  // approbation HUMAINE (`reviewedBy` posé par la console), un contenu généré retourne en
  // relecture, sauf si l'autorisation explicite `publicationSansRelectureAutorisee` est posée
  // (retour arrière depuis la console). Rien n'est supprimé : la fiche repasse « pending ».
  // Plan 365, publication automatique (CONTENT_PLAN_365_PUBLICATION_AUTO, éteint par défaut) :
  // origine + réglage + vérification des faits réussie. Ne libère QUE le plan 365 des deux
  // gardes de relecture ci-dessous ; la porte qualité, rendue plus bas, a le dernier mot.
  // Plan éteint (variable ET console) : pas de publication automatique, retour en relecture.
  // Une approbation humaine (reviewedBy) publie toujours : on ne lit alors rien.
  // Article test du plan 2027 (C24) : sans approbation HUMAINE (`reviewedBy`), jamais publié, quel
  // que soit le score ou le drapeau. Il retourne en relecture.
  if (!existingArticle && !review.reviewedBy && estEssaiPlan2027(cgJob.inputPayload)) {
    await logStepError(
      cgJob.id,
      "validation",
      "Publication refusée : article test du plan 2027, brouillon sans approbation humaine",
      { essai_plan_2027: true },
    );
    if (
      !(await retenirJobSiInchange(cgJob, reviewQueueId, {
        status: "needs_review",
        errorMessage: "essai_plan_2027",
      }))
    )
      return;
    await prisma.reviewQueue.update({
      where: { id: reviewQueueId },
      data: {
        status: "pending",
        reviewNotes: "[essai plan 2027] brouillon : jamais publié sans décision humaine",
      },
    });
    return;
  }
  // C44 lot 2 (R7) : article du BLOG sans relecture humaine, interrupteur de la console allumé (absent =
  // éteint). La relecture obligatoire de la console (C2) l'arrête toujours ; celle-ci levée, seul le FOND
  // retient, en aval (doctrine, preuve des faits, porte). Un `reviewedBy` humain reste un feu vert.
  // Deux conditions de plus : (1) la PREUVE DES FAITS complète (fact-check actif, marqueur, couverture),
  // la même que pour le plan 365 : sans elle l'article part en relecture humaine ; (2) un contenu du
  // plan 365 ne passe JAMAIS par ici : l'arrêt du plan (variable ET console) le coupe toujours.
  // La marque `chaine.relectureObligatoire` est déjà traitée plus haut (retour en relecture).
  const blogAuto =
    !existingArticle &&
    !review.reviewedBy &&
    !relectureExigeeParOrigine(cgJob.inputPayload) &&
    verifierPreuveDesFaits({ contentType: cgJob.contentType, output, env: process.env }).autorise &&
    blogSansRelectureHumaine(
      cgJob.contentType,
      await readContentGenConfigStricte<PolitiquesBlogAuto>("policies", {}),
    );
  const origineExigeRelecture =
    !existingArticle && !review.reviewedBy && relectureExigeeParOrigine(cgJob.inputPayload);
  const planAllume = origineExigeRelecture ? await planAllumePourPublicationIo(process.env) : false;
  const autoPlan365 =
    !existingArticle &&
    !review.reviewedBy &&
    verifierPlanAllume(planAllume).autorise &&
    verifierConditionsAvantPorte({
      inputPayload: cgJob.inputPayload,
      contentType: cgJob.contentType,
      output,
      env: process.env,
    }).autorise;
  // Publication sans humain décidée sur le seul FOND : plan 365 (double condition) ou blog (R7).
  const autoSouple = autoPlan365 || blogAuto;
  // Article de la chaîne : un contrôle non évalué, même de forme, garde l'article à relire.
  const deciderPorte = (issue: Parameters<typeof verifierPorteSansTolerance>[0]) =>
    parChaine ? verifierPorteToutEvalue(issue) : verifierPorteSansTolerance(issue);
  if (origineExigeRelecture && !planAllume) {
    await logStepError(
      cgJob.id,
      "validation",
      "Publication refusée : plan 365 éteint, relecture humaine obligatoire",
      { plan365_auto: "plan_eteint" },
    );
    if (
      !(await retenirJobSiInchange(cgJob, reviewQueueId, {
        status: "needs_review",
        errorMessage: "plan365_auto_plan_eteint",
      }))
    )
      return;
    await prisma.reviewQueue.update({
      where: { id: reviewQueueId },
      data: {
        status: "pending",
        reviewNotes: "[plan 365] plan éteint : publication automatique arrêtée, relecture humaine",
      },
    });
    rafraichirPastillesConsole();
    return;
  }
  // Relecture obligatoire dans la console (réglage absent compris) : elle arrête TOUT ce qui a été
  // approuvé automatiquement et n'est pas encore en ligne, titres 2027 et blog compris. Un article
  // approuvé par une personne (`reviewedBy`) part toujours.
  if (!existingArticle && !review.reviewedBy) {
    const politiquesPublication = await readContentGenConfig<PolitiquesRelecture>("policies", {});
    if (relectureObligatoire(politiquesPublication)) {
      await logStepError(
        cgJob.id,
        "validation",
        "Publication refusée : relecture humaine obligatoire (contenu généré non relu)",
        { relecture_obligatoire: true },
      );
      if (
        !(await retenirJobSiInchange(cgJob, reviewQueueId, {
          status: "needs_review",
          errorMessage: "relecture_humaine_obligatoire",
        }))
      )
        return;
      await prisma.reviewQueue.update({
        where: { id: reviewQueueId },
        data: {
          status: "pending",
          reviewNotes:
            "[relecture obligatoire] article approuvé automatiquement : la relecture est obligatoire, une personne doit l'approuver avant sa mise en ligne",
        },
      });
      rafraichirPastillesConsole();
      return;
    }
  }
  // Plan 365 : garde indépendante de la politique (§ 8.3). Un contenu issu du plan sans
  // approbation HUMAINE retourne en relecture, même si la case « sans relecture » est cochée.
  if (
    !existingArticle &&
    !review.reviewedBy &&
    !autoSouple &&
    relectureExigeeParOrigine(cgJob.inputPayload)
  ) {
    await logStepError(
      cgJob.id,
      "validation",
      "Publication refusée : contenu du plan 365, relecture humaine obligatoire",
      { plan365: true },
    );
    if (
      !(await retenirJobSiInchange(cgJob, reviewQueueId, {
        status: "needs_review",
        errorMessage: "relecture_humaine_plan_365",
      }))
    )
      return;
    await prisma.reviewQueue.update({
      where: { id: reviewQueueId },
      data: {
        status: "pending",
        reviewNotes: "[plan 365] relecture humaine obligatoire avant publication",
      },
    });
    rafraichirPastillesConsole();
    return;
  }
  // Offre « Journée IA » : filet de dernière minute pour tout chemin d'auto-approbation
  // (génération, boucle qualité, actualités). Sans approbation HUMAINE (`reviewedBy` posé
  // par la console), le contenu retourne en relecture, quelle que soit sa note.
  if (!existingArticle && !review.reviewedBy) {
    const campagne = cgJob.campaignId
      ? await prisma.coverageCampaign
          .findUnique({ where: { id: cgJob.campaignId }, select: { name: true } })
          .catch(() => null)
      : null;
    if (
      exigeRelectureHumaine({
        output,
        inputPayload: cgJob.inputPayload,
        campaignName: campagne?.name ?? null,
      })
    ) {
      await logStepError(
        cgJob.id,
        "validation",
        "Publication refusée : contenu qui parle de la Journée IA, relecture humaine obligatoire",
        { journee_ia: true },
      );
      if (
        !(await retenirJobSiInchange(cgJob, reviewQueueId, {
          status: "needs_review",
          errorMessage: "relecture_humaine_journee_ia",
        }))
      )
        return;
      await prisma.reviewQueue.update({
        where: { id: reviewQueueId },
        data: {
          status: "pending",
          reviewNotes: "[Journée IA] relecture humaine obligatoire avant publication",
        },
      });
      rafraichirPastillesConsole();
      return;
    }
  }
  // Promesse de résultat, client ou personne nommés avec un résultat, SANS chiffre ni guillemets : aucune
  // autre règle ne les voit. Sans approbation HUMAINE, l'article reste à relire, avec le motif.
  if (!existingArticle && !review.reviewedBy) {
    const motif = retenueSansRelecture({
      contentType: cgJob.contentType,
      output,
      inputPayload: cgJob.inputPayload,
    });
    if (motif) {
      await logStepError(cgJob.id, "validation", `Publication refusée : ${motif}`, {
        phrase_sans_preuve: true,
      });
      if (
        !(await retenirJobSiInchange(cgJob, reviewQueueId, {
          status: "needs_review",
          errorMessage: "phrase_sans_preuve",
        }))
      )
        return;
      await prisma.reviewQueue.update({
        where: { id: reviewQueueId },
        data: {
          status: "pending",
          reviewNotes: [review.reviewNotes?.slice(0, 500), motif]
            .filter(Boolean)
            .join("\n")
            .slice(0, 2000),
        },
      });
      rafraichirPastillesConsole();
      return;
    }
  }
  // Contrôle d'honnêteté des « études de cas » : faux témoignage, chiffre de résultat sans
  // source, contradiction avec la fiche « exemple »… Un cas avec problèmes n'est JAMAIS publié
  // automatiquement : il reste en relecture (puis réécriture). Autres types : jamais touchés.
  if (!existingArticle && !review.reviewedBy) {
    const controleCas = analyserArticleCas(
      typeof output.bodyHtml === "string" ? output.bodyHtml : "",
      cgJob.contentType,
    );
    if (controleCas.problemes.length > 0) {
      const resumeCas = controleCas.problemes.join(" | ").slice(0, 400);
      await logStepError(
        cgJob.id,
        "quality_check",
        "Publication refusée : étude de cas qui ne passe pas le contrôle d'honnêteté",
        { problemes: controleCas.problemes },
      );
      if (
        !(await retenirJobSiInchange(cgJob, reviewQueueId, {
          status: "needs_review",
          errorMessage: "controle_cas_non_passe",
        }))
      )
        return;
      await prisma.reviewQueue.update({
        where: { id: reviewQueueId },
        data: {
          status: "pending",
          reviewNotes: [
            review.reviewNotes?.slice(0, 500),
            `[contrôle des cas] réécriture ou relecture humaine requise : ${resumeCas}`,
          ]
            .filter(Boolean)
            .join("\n")
            .slice(0, 1000),
        },
      });
      rafraichirPastillesConsole();
      return;
    }
  }
  // Un article déjà inséré pour ce job (retry après insertion) n'est jamais retenu ici.
  if (!existingArticle && violationsSurface.length > 0 && derogation) {
    await passeOutre(`interdit de doctrine (${resumerViolations(violationsSurface)})`);
  } else if (!existingArticle && violationsSurface.length > 0) {
    const resume = resumerViolations(violationsSurface);
    await logStepError(
      cgJob.id,
      "doctrine_check",
      `Publication refusée : interdit de doctrine à la publication (${resume})`,
      {
        faults: violationsSurface.map((v) => ({
          code: v.code,
          champ: v.champ,
          extrait: v.extrait,
        })),
      },
    );
    if (
      !(await retenirJobSiInchange(cgJob, reviewQueueId, {
        status: "needs_review",
        errorMessage: `doctrine_publication: ${resume}`.slice(0, 500),
      }))
    )
      return;
    await prisma.reviewQueue.update({
      where: { id: reviewQueueId },
      data: {
        status: "pending",
        // On ajoute la cause à la note de l'humain au lieu de l'écraser. La console
        // ne permet pas de modifier le texte : il faut rejeter la fiche ou relancer la génération.
        reviewNotes: [
          review.reviewNotes?.slice(0, 500),
          `Retenu à la publication (interdit de doctrine) : ${resume.slice(0, 400)} — rejeter ou relancer la génération, le texte n'est pas modifiable dans la console`,
        ]
          .filter(Boolean)
          .join("\n")
          .slice(0, 1000),
      },
    });
    rafraichirPastillesConsole();
    console.log(
      JSON.stringify({ event: "publish_doctrine_hold", jobId: cgJob.id, faults: resume }),
    );
    return;
  }

  // Porte qualité, POINT FINAL (Q10, conception § 3 P3). Drapeau CONTENT_PORTE_QUALITE éteint
  // par défaut : `appliquerPointFinalPorte` rend « inerte » sans rien lire ni écrire, donc la
  // publication est strictement celle d'avant. Allumé : tout ce qui n'est pas « publiable »
  // est retenu (échec fermé) ; un report B17 (coupe-circuit) laisse le contenu en attente.
  // Un article déjà inséré pour ce job (retry après insertion) n'est jamais retenu ici.
  // Preuve de la double condition (Q2) : posée seulement ici, après le verdict de la porte rendu
  // à l'instant ; décide du tier de naissance. Jamais lue dans l'entrée du job.
  let doubleConditionVerifiee = false;
  let doubleConditionArticle = false;
  // Intention réservée par CETTE tentative : rendue si le contenu n'est pas publié.
  let intentionReservee: string | null = null;
  if (!existingArticle && !forcee) {
    // Les générateurs habituels n'écrivent ni le mot-clé principal ni les apports, et ne déclarent
    // pas l'intention : complétés ici, en mémoire. Les critères et les seuils restent les mêmes.
    let sortiePorte: typeof output = output;
    if (process.env.CONTENT_PORTE_QUALITE === "true") {
      const entreeJob = cgJob.inputPayload as Record<string, unknown> | null;
      // Textes écrits avant la garantie des liens internes à la génération : complétés ici, dans
      // `output`, pour que le texte jugé par la porte soit exactement le texte publié. Le module pur
      // `a-blanc` fait la même préparation pour l'écran d'approbation ; ici on réassigne le résultat.
      const prepare = preparerSortiePourPorte(cgJob.contentType, output, entreeJob, getCatalogue());
      if (typeof prepare.retouchee.bodyHtml === "string") {
        output.bodyHtml = prepare.retouchee.bodyHtml;
      }
      if (typeof prepare.retouchee.metaDescription === "string") {
        output.metaDescription = prepare.retouchee.metaDescription;
      }
      sortiePorte = prepare.jugee;
      const motClePorte = motClePourPorte(output, entreeJob);
      if (motClePorte) {
        const declaration = await declarerIntentionReelle(cgJob.id, motClePorte);
        if (declaration.issue === "declaree") intentionReservee = declaration.cle;
        console.log(
          JSON.stringify({
            event: "publish_porte_intention",
            jobId: cgJob.id,
            declaration: libelleDeclaration(declaration),
          }),
        );
      }
    }
    const porte = await appliquerPointFinalPorte(
      cgJob.id,
      cgJob.contentType,
      sortiePorte,
      review.reviewedBy,
    );
    const retenuParPorte =
      porte.action === "reporter" ||
      porte.action === "retenir" ||
      (autoSouple && !deciderPorte(porte).autorise);
    if (intentionReservee && retenuParPorte) {
      await libererIntentionReelle(cgJob.id, intentionReservee);
    }
    doubleConditionVerifiee =
      autoPlan365 &&
      doubleConditionPlan365Verifiee({
        inputPayload: cgJob.inputPayload,
        contentType: cgJob.contentType,
        output,
        env: process.env,
        porte,
      });
    doubleConditionArticle = doubleConditionArticleVerifiee({
      contentType: cgJob.contentType,
      output,
      env: process.env,
      porte,
      reviewedBy: review.reviewedBy,
      existingArticle: false,
    });
    // Sans humain (plan 365 ou blog R7) : seul le FOND de la porte compte (C44 lot 2). Un critère de
    // forme non « ok » n'empêche plus la publication ; il est noté au journal. Report B17 : traité
    // juste après. Tout verdict de fond ou toute retenue de preuve : relecture.
    if (autoSouple && porte.action !== "reporter" && porte.action !== "retenir") {
      const decisionPorte = deciderPorte(porte);
      if (!decisionPorte.autorise) {
        await logStepError(
          cgJob.id,
          "validation",
          `Publication automatique refusée (${decisionPorte.refus})`,
          { plan365_auto: decisionPorte.refus, blog_auto: blogAuto },
        );
        if (
          !(await retenirJobSiInchange(cgJob, reviewQueueId, {
            status: "needs_review",
            errorMessage: `plan365_auto_${decisionPorte.refus}`.slice(0, 500),
          }))
        )
          return;
        await prisma.reviewQueue.update({
          where: { id: reviewQueueId },
          data: {
            status: "pending",
            reviewNotes:
              "[publication automatique] refusée : la porte qualité a un motif de fond, relecture humaine",
          },
        });
        rafraichirPastillesConsole();
        return;
      }
    }
    if (porte.action === "reporter") {
      console.log(
        JSON.stringify({ event: "publish_porte_report", jobId: cgJob.id, raison: porte.raison }),
      );
      await job.moveToDelayed(msUntilDripStart(), job.token);
      throw new DelayedError();
    }
    // Décision unique (C50) : la forme ne retient jamais, elle est NOTÉE. Le point final a déjà décidé
    // (`decider`) : « retenir » = un motif de FOND, « publier » = rien de grave, défauts de forme notés.
    if (porte.action === "publier") {
      const notes = ligneNotesForme(porte.notesForme ?? []);
      if (notes) {
        await logStep(cgJob.id, "validation", `Défauts de forme notés : ${notes}`, {
          avertissements_porte: porte.notesForme,
        });
        try {
          await prisma.reviewQueue.update({
            where: { id: reviewQueueId },
            data: {
              reviewNotes: [review.reviewNotes?.slice(0, 500), notes]
                .filter(Boolean)
                .join("\n")
                .slice(0, 2000),
            },
          });
        } catch {
          // La note est une aide à la relecture : sa perte ne retient jamais une publication.
        }
      }
    }
    if (porte.action === "retenir") {
      await logStepError(
        cgJob.id,
        "validation",
        `Publication refusée par la porte qualité (${porte.code})`,
        { raison: porte.raison },
      );
      if (
        !(await retenirJobSiInchange(cgJob, reviewQueueId, {
          status: "needs_review",
          errorMessage: porte.code.slice(0, 500),
        }))
      )
        return;
      await prisma.reviewQueue.update({
        where: { id: reviewQueueId },
        data: {
          status: "pending",
          reviewNotes: [
            review.reviewNotes?.slice(0, 500),
            `Retenu par la porte qualité : ${porte.raison.slice(0, 400)}`,
          ]
            .filter(Boolean)
            .join("\n")
            .slice(0, 1000),
        },
      });
      rafraichirPastillesConsole();
      return;
    }
  }

  // Troncature défensive aux limites des colonnes DB (article_translations :
  // title varchar(255), meta_title varchar(70), meta_description varchar(160)).
  // 2026-06-25 : un LLM produisant un metaDescription > 160 car faisait crasher
  // tout le publish (P2000 « value too long ») → article jamais publié. Dernière
  // ligne de défense couvrant TOUS les content types, quel que soit le prompt.
  // Audit SEO/GEO P5 : coupe à la limite de mot, mot-clé du metaTitle et unicité (corrections sûres
  // seulement, le reste est journalisé). Lecture seule des autres articles ; jamais bloquant.
  // C28 — nettoyeur final du texte généré : aucun prénom de persona, pas de « L'équipe Axion-IA »,
  // marque écrite « Axion-IA.com » (URL et e-mails intacts). Avant les métas et toute porte, pour
  // que les contrôles (longueurs comprises) voient le texte tel qu'il sera publié.
  nettoyerChampsGeneres(output);
  const inputPayloadMetas = cgJob.inputPayload as Record<string, unknown> | null;
  // Campagne : pas de primaryKeyword en entrée ; repli sur le mot-clé recopié dans la sortie.
  const motCleMetas = motCleDuJob(cgJob.contentType, inputPayloadMetas, output);
  const metasBrutes = {
    title: typeof output.title === "string" ? output.title : "Sans titre",
    metaTitle: typeof output.metaTitle === "string" ? output.metaTitle : "",
    metaDescription: typeof output.metaDescription === "string" ? output.metaDescription : "",
    directAnswer: typeof output.directAnswer === "string" ? output.directAnswer : null,
    motCle: motCleMetas,
  };
  const metasPrises = existingArticle
    ? undefined
    : await lireMetasPrises(
        {
          titres: [metasBrutes.title],
          metaTitres: [metasBrutes.metaTitle, titreEnMetaTitre(metasBrutes.title) ?? ""].filter(
            (m) => m !== "",
          ),
          metaDescriptions: [
            metasBrutes.metaDescription,
            couperMetaDescription(metasBrutes.directAnswer ?? "", 160),
          ],
        },
        refreshArticleIdDe(cgJob.inputPayload),
      ).catch(() => undefined);
  const metas = preparerMetas(
    metasBrutes,
    metasPrises ?? { titres: new Set(), metaTitres: new Set(), metaDescriptions: new Set() },
  );
  const { title, metaTitle, metaDescription } = metas;
  if (
    metas.corrections.length > 0 ||
    metas.restes.length > 0 ||
    metas.defautsMetaTitre.length > 0
  ) {
    await logStep(
      cgJob.id,
      "validation",
      `Métas : ${[...metas.corrections, ...metas.restes].join(" ; ")}`,
      {
        metas_corrections: metas.corrections,
        metas_restes: metas.restes,
        metas_defauts_meta_titre: metas.defautsMetaTitre,
      },
    );
  }
  // Faits AVANT mise en ligne (audit G7, M6, M10) : lien hors catalogue, reprise de la source RSS,
  // chiffre sans source. Module à part ; remplace `output.bodyHtml` si des phrases sont retirées.
  if (
    !existingArticle &&
    !review.reviewedBy &&
    (await appliquerFaitsAvantPublication({
      cgJobId: cgJob.id,
      reviewQueueId,
      contentType: cgJob.contentType,
      output,
      inputPayload: cgJob.inputPayload,
      reviewNotes: review.reviewNotes,
    }))
  ) {
    return;
  }
  // SEO avant mise en ligne (audit § 6, P5) : métas, H1/Markdown dans le corps, H2, mot-clé. Bloquant
  // sans drapeau ; ni article déjà inséré ni approbation humaine (`reviewedBy`).
  if (
    !existingArticle &&
    !review.reviewedBy &&
    (await appliquerSeoAvantPublication({
      cgJobId: cgJob.id,
      reviewQueueId,
      contentType: cgJob.contentType,
      title,
      metaTitle,
      metaDescription,
      bodyHtml: typeof output.bodyHtml === "string" ? output.bodyHtml : "",
      motCle: motCleMetas,
      reviewNotes: review.reviewNotes,
    }))
  ) {
    return;
  }
  const bodyHtml = typeof output.bodyHtml === "string" ? output.bodyHtml : "";
  const bodyText = typeof output.bodyText === "string" ? output.bodyText : "";

  // P1-3 P4 Sprint — Vérifier que metaTitle contient le keyword principal.
  const inputPayloadRaw = cgJob.inputPayload as Record<string, unknown> | null;
  const primaryKeyword = motCleDuJob(cgJob.contentType, inputPayloadRaw, output);
  if (primaryKeyword && !metaTitle.toLowerCase().includes(primaryKeyword.toLowerCase())) {
    await logStep(
      cgJob.id,
      "validation",
      `metaTitle manque keyword "${primaryKeyword}" — seoTitleNotOptimized`,
      {
        meta_title: metaTitle,
        primary_keyword: primaryKeyword,
        seo_title_not_optimized: true,
      },
    );
  }

  // Sprint S+2 City Domination — Phase C strat ville (audit profond hotfix
  // 2026-05-18) : extraction sécurisée du champ `mentionedCities` produit
  // par les generators (landing-ville.ts:188+). Audit indépendant a relevé
  // que le worker omettait ce field à l'insert → articles factory avaient
  // `mentioned_cities=[]` même quand le generator avait correctement extrait
  // les villes. Conséquence : hub ville `getBlogArticlesByVille` retournait
  // [] → Phase C autotag inopérante côté DB. Fix : extraction typée tolérante
  // (string[] uniquement, items string non-vides), max 20 (cap anti-spam SEO
  // cohérent avec extractMentionedCitiesFromText:maxCities default).
  const mentionedCitiesRaw = output["mentionedCities"];
  const mentionedCities: string[] = Array.isArray(mentionedCitiesRaw)
    ? mentionedCitiesRaw
        .filter((s): s is string => typeof s === "string" && s.length > 0)
        .slice(0, 20)
    : [];
  const directAnswer = typeof output.directAnswer === "string" ? output.directAnswer : null;
  const faqJson = output.faqJson ?? output.faq ?? null;
  // Refonte templates 2026-06-22 — « Point clé » + avis d'expert interne.
  // Le nom/titre de l'expert proviennent de la banque interne (expert-bank.ts),
  // jamais du LLM (anti-fabrication) ; on persiste tel quel si présent.
  const keyTakeaway =
    typeof output.keyTakeaway === "string" && output.keyTakeaway.trim().length > 0
      ? output.keyTakeaway.trim()
      : null;
  const expertQuoteRaw = output.expertQuote as
    { name?: unknown; title?: unknown; text?: unknown } | undefined;
  const expertQuote =
    expertQuoteRaw &&
    typeof expertQuoteRaw.name === "string" &&
    typeof expertQuoteRaw.text === "string" &&
    expertQuoteRaw.name.trim().length > 0 &&
    expertQuoteRaw.text.trim().length > 0
      ? {
          name: expertQuoteRaw.name.trim(),
          title: typeof expertQuoteRaw.title === "string" ? expertQuoteRaw.title.trim() : null,
          text: expertQuoteRaw.text.trim(),
        }
      : null;
  // ── P0 perfection 2026 — Gate de complétude qualité ───────────────────────
  // Avant ce gate, un article sans réponse directe / FAQ ≥4 / point clé / avis
  // d'expert / ≥2 citations était publié quand même (champs coercés vers null) →
  // articles « à trous » indexés, zéro Position 0 / AI Overview / citation LLM.
  // On valide AVANT l'insert. Flag-gated (pattern maison, cf. QUALITY_PROFILES) :
  //   - CONTENT_QUALITY_GATE_ENABLED !== "true" → on LOG seulement (zéro
  //     changement de comportement au deploy : observabilité du taux de rejet) ;
  //   - === "true" → refus de publication (status `failed` + errorMessage) + stop.
  // citationCount : liens du catalogue, plus les sites officiels quand une personne a approuvé
  // (fonction pure, voir compter-sources.ts).
  {
    // Actualité sans lien source (blog-from-rss) : 0 source (la porte la retient si elle est active).
    const gateCitationCount = compterSourcesPourPorte(
      output.sourceActualiteAbsente === true,
      bodyHtml,
      !!review.reviewedBy,
    );
    const gate = validateDataQuality({
      contentType: cgJob.contentType,
      keyTakeaway,
      expertQuote: expertQuote ? { name: expertQuote.name, text: expertQuote.text } : null,
      faqJson,
      directAnswer,
      citationCount: gateCitationCount,
      // Actualité avec lien source : une seule source est normale, le manque est noté, jamais bloquant.
      citationsEnForme:
        cgJob.contentType === "blog_from_rss" && output.sourceActualiteAbsente !== true,
    });
    if (gate.notes.length > 0) {
      await logStep(
        cgJob.id,
        "validation",
        `Défauts de forme notés (complétude) : ${gate.notes.join(" ; ")}`,
        { avertissements_completude: gate.notes },
      );
      try {
        await prisma.reviewQueue.update({
          where: { id: reviewQueueId },
          data: {
            reviewNotes: [
              review.reviewNotes?.slice(0, 500),
              `À améliorer (non bloquant) : ${gate.notes.join(" ; ")}`,
            ]
              .filter(Boolean)
              .join("\n")
              .slice(0, 2000),
          },
        });
      } catch {
        // La note est une aide à la relecture : sa perte ne retient jamais une publication.
      }
    }
    if (!gate.ok) {
      const enforced = process.env.CONTENT_QUALITY_GATE_ENABLED === "true";
      await logStepError(
        cgJob.id,
        "quality_gate",
        `Complétude insuffisante (${enforced ? "BLOQUÉ" : "log seul"}): ${gate.reasons.join(" ; ")}`,
        { reasons: gate.reasons, enforced, content_type: cgJob.contentType },
      );
      // Un article déjà EN LIGNE (relance) n'est jamais remis en attente par cette porte :
      // elle protège la première publication, pas une page déjà servie.
      // « Approuver quand même » (C52) : l'admin force, la porte de complétude ne retient pas (le défaut reste journalisé).
      if (enforced && !forcee && existingArticle?.status !== "published") {
        await markPublishJobFailed(reviewQueueId, `quality_gate: ${gate.reasons.join(" ; ")}`);
        await retirerFicheApprouvee(
          reviewQueueId,
          "pending",
          `[porte de complétude] ${gate.reasons.join(" ; ")}`,
        );
        return;
      }
    }
  }

  // Refonte 2026-06-22 — RÉGÉNÉRATION EN PLACE. Si le job porte `refreshArticleId`
  // dans inputPayload (créé par l'action regenerateArticle), on MET À JOUR
  // l'article existant au lieu d'en créer un nouveau : le slug FR est PRÉSERVÉ
  // (URL inchangée → zéro 301, zéro doublon SEO). On résout ici le slug d'origine
  // pour que injectDeepArticleLinks (self-link exclusion) + les logs l'utilisent.
  const refreshArticleId =
    typeof inputPayloadRaw?.refreshArticleId === "string" &&
    inputPayloadRaw.refreshArticleId.length > 0
      ? inputPayloadRaw.refreshArticleId
      : null;
  let refreshTranslationId: string | null = null;
  let refreshPreservedSlug: string | null = null;
  let refreshExcerptExistant = false;
  let refreshNoteStockee: number | null = null;
  let refreshAncienCorps: string | null = null;
  let refreshImageEnTete: string | null = null;
  if (refreshArticleId) {
    // F130 : un article écrit à la main (ou d'origine inconnue) n'est jamais réécrit ; refus avant
    // toute écriture. Sans jobCourant ni contrôle de type : un refresh déjà publié reste republiable
    // (generatedByJobId vaut alors ce job).
    const verdictRefresh = await articleRegenerable(refreshArticleId);
    if (!verdictRefresh.ok) {
      await logStepError(cgJob.id, "validation", verdictRefresh.message, {
        motif: verdictRefresh.motif,
        article_id: refreshArticleId,
      });
      await markPublishJobFailed(reviewQueueId, verdictRefresh.message);
      await retirerFicheApprouvee(
        reviewQueueId,
        "pending",
        `[refresh refusé] ${verdictRefresh.message}`,
        ["approved", "promoted_t1"],
      );
      return;
    }
    const articleStocke = await prisma.article.findUnique({
      where: { id: refreshArticleId },
      select: { qualityScore: true },
    });
    // F130 — image d'en-tête actuelle (jamais reprise dans le corps) : lecture à part pour garder
    // intacte la lecture de la note stockée ci-dessus.
    const enTeteStocke = await prisma.article.findUnique({
      where: { id: refreshArticleId },
      select: { featuredImage: true },
    });
    refreshImageEnTete = enTeteStocke?.featuredImage ?? null;
    refreshNoteStockee = articleStocke?.qualityScore ?? null;
    const existingTr = await prisma.articleTranslation.findFirst({
      where: { articleId: refreshArticleId, locale: "fr" },
      select: { id: true, slug: true, excerpt: true, metaDescription: true, body: true },
    });
    if (!existingTr) {
      // La cible de régénération n'a plus de traduction FR : on refuse plutôt
      // que de créer un doublon (il n'y a plus d'URL à préserver).
      throw new Error(`refresh target article ${refreshArticleId} has no fr translation — abort`);
    }
    refreshAncienCorps = existingTr.body ?? null;
    refreshTranslationId = existingTr.id;
    refreshPreservedSlug = existingTr.slug;
    // Un chapô écrit à la main n'est jamais écrasé ; celui posé par ce worker (égal à
    // l'ancienne meta-description) est renouvelé avec elle.
    const ancienChapo = (existingTr.excerpt ?? "").trim();
    refreshExcerptExistant =
      ancienChapo.length > 0 && ancienChapo !== (existingTr.metaDescription ?? "").trim();
  }

  // Slug régénéré par le generator (ou dérivé du titre). Sur le chemin REFRESH,
  // on PRÉSERVE par défaut le slug d'origine (URL stable = zéro 301), MAIS si le
  // generator propose explicitement un slug différent, on bascule sur un vrai
  // rename historisé (cf. plus bas, dans la transaction) → l'ancien slug part en
  // 301 au lieu de 404.
  // Toujours ASCII (V1-2) : un slug accentué proposé par le générateur est normalisé ;
  // sur un refresh, l'ancien slug accentué part alors en 301 via l'historique.
  const regeneratedSlug = slugAsciiArticle(output.slug, title, `article-${cgJob.id.slice(0, 8)}`);
  // Rename effectif sur refresh : le generator a proposé un slug différent de
  // celui préservé. Déterministe → calculé hors transaction pour que tout le
  // downstream (revalidate, IndexNow, logs) utilise le NOUVEAU slug.
  const refreshSlugChanged = refreshRenommeLeSlug(refreshPreservedSlug, regeneratedSlug);
  // NOUVEL article seulement (ni refresh ni relance sur un article déjà créé) : slug du mot-clé
  // (`slugSeo`), repli sur le slug du générateur. Le chemin refresh reste strictement inchangé.
  // Une adresse corrigée à la main l'emporte sur le mot-clé (`adresseFinale`).
  const adresseNouvelle = existingArticle ? null : adresseFinale(cgJob, title);
  let slugCandidate =
    adresseNouvelle ??
    (refreshSlugChanged ? regeneratedSlug : (refreshPreservedSlug ?? regeneratedSlug));
  // Dernier contrôle, sur l'adresse qui part vraiment (le titre final a pu la changer).
  const interditFinal = adresseNouvelle
    ? messageRefusNonForcable(cgJob.contentType, output, adresseNouvelle)
    : null;
  if (interditFinal) {
    if (!derogation) return retenirInterdit(interditFinal);
    await passeOutre(interditFinal);
  }
  // Slug déjà pris (2026-09-26) — NOUVEL article uniquement : le sujet est déjà
  // couvert, on REFUSE de publier au lieu de suffixer -2, -3 (cf.
  // new-article-slug.ts : les suffixes publiaient de vrais doublons). Le chemin
  // REFRESH est intact (rename historisé géré plus bas). Une race rarissime
  // entre ce check et l'insert reste couverte par la contrainte DB.
  if (!refreshArticleId && !existingArticle) {
    const adressePrise = (slug: string) => adresseEstPrise(prisma, slug);
    let freeSlug = await resolveNewArticleSlug(slugCandidate, adressePrise);
    // Deux pages ne peuvent pas avoir la même adresse : avec la dérogation, adresse numérotée.
    if (!freeSlug && derogation && slugCandidate.trim().length > 0) {
      for (let n = 2; n <= 20 && !freeSlug; n++) {
        freeSlug = await resolveNewArticleSlug(`${slugCandidate}-${n}`, adressePrise);
      }
      if (freeSlug) {
        await passeOutre(`adresse « ${slugCandidate} » déjà prise, publié sous « ${freeSlug} »`);
        slugCandidate = freeSlug;
      }
    }
    if (!freeSlug) {
      await logStep(
        cgJob.id,
        "validation",
        `Doublon refusé : le slug "${slugCandidate}" est déjà publié`,
        { slug: slugCandidate, duplicate: true },
      );
      if (review.reviewedBy && !derogation) {
        return rendreARelire(
          `une autre page a déjà l'adresse « ${slugCandidate} ». « Publier quand même » publie à une adresse numérotée.`,
        );
      }
      await markPublishJobFailed(reviewQueueId, `duplicate_slug: ${slugCandidate}`);
      await retirerFicheApprouvee(reviewQueueId, "rejected", `[doublon de slug] ${slugCandidate}`);
      return;
    }
  }
  // Sujet imposé du plan : DERNIER contrôle avant publication, sur le titre et le slug finaux
  // (le texte rédigé peut avoir dérivé du titre demandé), contre tous les contenus publiés et en
  // file. Un doublon n'est jamais publié : le job est écarté avec son motif, la fiche rejetée, et
  // les sujets suivants ne sont pas bloqués. Refresh et article existant : hors champ.
  if (!refreshArticleId && !existingArticle && estJobDuPlan(cgJob.inputPayload)) {
    const doublonSujet = await chercherDoublonSujet({
      titre: title,
      jobId: cgJob.id,
      jobCreeLe: cgJob.createdAt,
      horsBlog: "signaler",
    });
    if (doublonSujet && derogation) {
      await passeOutre(motifEcarteDoublon(doublonSujet, "avant publication"));
    } else if (doublonSujet) {
      const motif = motifEcarteDoublon(doublonSujet, "avant publication");
      await logStep(cgJob.id, "validation", `Publication refusée : ${motif}`, {
        duplicate: true,
        regle: doublonSujet.regle,
      });
      if (review.reviewedBy) {
        return rendreARelire(
          `ce sujet est déjà traité par un autre contenu. ${doublonSujet.detail}`,
        );
      }
      try {
        await prisma.contentGenJob.updateMany({
          where: {
            id: cgJob.id,
            status: { in: ["approved", "publishing", "needs_review"] },
          },
          data: { status: "cancelled", errorMessage: motif, completedAt: new Date() },
        });
      } catch (e) {
        console.warn(
          `[publish] could not cancel duplicate job ${cgJob.id}:`,
          e instanceof Error ? e.message : String(e),
        );
      }
      await retirerFicheApprouvee(reviewQueueId, "rejected", `[doublon] ${doublonSujet.detail}`);
      return;
    }
    // Un voisin FAQ / glossaire / guide n'annule pas un article déjà écrit : alerte seulement.
    const voisin = await chercherVoisinHorsBlog({ titre: title });
    if (voisin) {
      await logStep(
        cgJob.id,
        "validation",
        `Alerte doublon (publication maintenue) : ${voisin.detail}`,
        { duplicate: false, alerte: true, regle: voisin.regle, genre: voisin.avec.genre ?? null },
      );
      console.warn(
        JSON.stringify({
          event: "plan365.voisin_hors_blog_publication",
          jobId: cgJob.id,
          regle: voisin.regle,
          genre: voisin.avec.genre ?? null,
        }),
      );
    }
  }
  const wordCount = typeof output.wordCount === "number" ? output.wordCount : null;
  const readingTimeMinutes =
    typeof output.readingTimeMinutes === "number" ? output.readingTimeMinutes : null;

  // B.6 P0-4 P1.5 — Hero image assignment depuis image-bank.
  // content-gen-worker pose heroImageFilePath sur outputJsonRaw quand un match
  // image-bank existe. On le propage dans Article.featuredImage (string URL).
  // Si null → Article.featuredImage reste undefined (Will assigne via admin).
  const heroImageFilePathRaw =
    typeof output["heroImageFilePath"] === "string"
      ? (output["heroImageFilePath"] as string).trim()
      : null;
  const heroImageSourceRaw =
    typeof output["heroImageSource"] === "string"
      ? (output["heroImageSource"] as string).trim()
      : null;
  // VIS-08 (audit visibilité 2026-06-05) — alt sémantique de l'image hero
  // (calculé par assign-hero-image, propagé par content-gen-worker dans
  // outputJsonRaw.heroImageAlt). Avant ce patch il n'était jamais persisté →
  // la page retombait sur alt={title} (signal Google Images faible).
  const heroImageAltRaw =
    typeof output["heroImageAlt"] === "string" ? (output["heroImageAlt"] as string) : null;
  // Unsplash hero (Option A 2026-06-16) — attribution photographe CGU §6,
  // renseignée uniquement quand la hero est une photo Unsplash hotlinkée
  // (null pour image-bank : le crédit est alors dérivé de l'ImageAsset côté loader).
  const heroPhotographerNameRaw =
    typeof output["heroImagePhotographerName"] === "string"
      ? (output["heroImagePhotographerName"] as string)
      : null;
  const heroPhotographerUrlRaw =
    typeof output["heroImagePhotographerUrl"] === "string"
      ? (output["heroImagePhotographerUrl"] as string)
      : null;

  // ── Fix fiabilité P1 (2026-06-25) — RE-VALIDATION DE FORME de la hero ────────
  // Avant ce patch, `heroImageFilePath` lu depuis outputJsonRaw était persisté
  // tel quel dans Article.featuredImage SANS contrôle. Un generator bugué / un
  // provider Unsplash renvoyant une URL tronquée (`https:/…`, chaîne vide après
  // trim, chemin relatif sans `/`) écrivait une URL cassée → <Image> throw au
  // rendu OU og:image/JSON-LD malformés. On valide UNIQUEMENT la FORME (zéro
  // appel réseau bloquant — pas de HEAD synchrone qui ralentirait le worker) :
  //   - URL absolue http(s):// bien formée (parsable), OU
  //   - chemin local commençant par `/` (image-bank normalisée, cf. normalizeBankPath).
  // Si invalide → on logue un WARN et on persiste null PROPREMENT (le rendu a
  // déjà un fallback : alt={title}, pas d'image). On NE BLOQUE JAMAIS la
  // publication. Quand le filePath est nullifié, on droppe aussi alt + crédit
  // photographe (orphelins sans image).
  function isValidHeroUrl(value: string): boolean {
    if (value.startsWith("/")) return !value.startsWith("//"); // chemin local (pas un proto-relatif //host)
    if (/^https?:\/\//i.test(value)) {
      try {
        const u = new URL(value);
        return u.hostname.length > 0;
      } catch {
        return false;
      }
    }
    return false;
  }
  let heroImageFilePath: string | null = heroImageFilePathRaw;
  if (heroImageFilePath !== null) {
    const formOk = heroImageFilePath.length > 0 && isValidHeroUrl(heroImageFilePath);
    // Source manquante = signal d'un payload hero incomplet (cf. heroImageSource
    // posé par content-gen-worker pour toute hero réelle). On loggue mais on ne
    // nullifie QUE si la forme de l'URL est aussi en cause (tolérance rétrocompat
    // aux articles antérieurs où la source n'était pas propagée).
    if (!formOk) {
      console.warn(
        JSON.stringify({
          event: "hero_image_invalid",
          jobId: cgJob.id,
          reason: "malformed_url",
          rawValue: heroImageFilePath.slice(0, 200),
          source: heroImageSourceRaw,
        }),
      );
      heroImageFilePath = null;
    } else if (!heroImageSourceRaw) {
      console.warn(
        JSON.stringify({
          event: "hero_image_missing_source",
          jobId: cgJob.id,
          rawValue: heroImageFilePath.slice(0, 200),
        }),
      );
    }
  }
  // Si la hero a été nullifiée, on droppe les métadonnées orphelines associées.
  let heroImageAlt = heroImageFilePath ? heroImageAltRaw : null;
  let heroPhotographerName = heroImageFilePath ? heroPhotographerNameRaw : null;
  let heroPhotographerUrl = heroImageFilePath ? heroPhotographerUrlRaw : null;
  // Aucune photo trouvée à la génération : un second essai ici, jamais bloquant.
  if (!heroImageFilePath && !refreshImageEnTete && cgJob.contentType !== "blog_from_rss") {
    const entree = cgJob.inputPayload as Record<string, unknown> | null;
    const texteDe = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
    const photo = await photoALaPublication({
      jobId: cgJob.id,
      contentType: cgJob.contentType,
      motCle: texteDe(output["primaryKeyword"]) || texteDe(entree?.["primaryKeyword"]),
      titre: texteDe(output["title"]),
    });
    if (photo) {
      heroImageFilePath = photo.url;
      heroImageAlt = photo.alt;
      heroPhotographerName = photo.photographerName;
      heroPhotographerUrl = photo.photographerUrl;
    }
  }

  // B.7 P0-6 P1.5 — Outline SimHash propage depuis content-gen-worker.
  const outlineSimhash =
    typeof output["outlineSimhash"] === "string" ? (output["outlineSimhash"] as string) : null;

  // #2 2026-06-14 — Fingerprint sémantique (topic-fingerprint) propagé depuis le
  // content-gen-worker ; persisté sur Article pour la dedup cross-entry future.
  const topicFingerprint =
    typeof output["topicFingerprint"] === "string" ? (output["topicFingerprint"] as string) : null;

  // E7 (traçabilité AI-Act) — IDs des entrées KB (KnowledgeEntry) réellement
  // injectées dans le prompt via kbRetrieve(), propagés par le generator dans
  // GeneratorOutput.kbEntryIds (cf. generators/types.ts) → spread dans
  // outputJsonRaw. Persistés tels quels dans Article.kbChunkIds (schema) pour
  // l'audit trail RAG « quels faits KB ont nourri quel article ». Garde sûre :
  // absent / non-array / items non-string → [] (jamais d'exception).
  const kbEntryIdsRaw = output["kbEntryIds"];
  const kbChunkIds: string[] = Array.isArray(kbEntryIdsRaw)
    ? kbEntryIdsRaw.filter((s): s is string => typeof s === "string" && s.length > 0)
    : [];

  const isNews = cgJob.contentType === "blog_from_rss";
  const rssSourceUrl =
    typeof (cgJob.inputPayload as Record<string, unknown>)?.rssLink === "string"
      ? ((cgJob.inputPayload as Record<string, unknown>).rssLink as string)
      : null;
  const rssSourceName =
    typeof (cgJob.inputPayload as Record<string, unknown>)?.rssSourceName === "string"
      ? ((cgJob.inputPayload as Record<string, unknown>).rssSourceName as string)
      : null;

  // Constat 3 (audit CG 2026-12-16) — toute la suite d'après validation est
  // regroupée ici et IDEMPOTENTE (jobIds déterministes fact-check-<job>,
  // qa-extract-<job>, indexnow-<article>-publish) : une relance après une
  // coupure entre le commit et ces étapes la rejoue (branche `existingArticle`).
  // La revalidation ISR passe en premier, avant tout ce qui peut échouer.
  const effetsPostPublication = async (
    article: {
      id: string;
      publishedAt?: Date | null;
      qualityScore?: number | null;
      plagiarismScore?: { toString(): string } | number | null;
    },
    indexationTier: string,
    // Slug RÉEL de l'article en ligne (à la relance, `slugCandidate` est recalculé depuis la
    // sortie du générateur et peut différer de l'URL publiée).
    slugEffets: string,
  ): Promise<void> => {
    // P1-16 fix audit opérationnel 2026-05-14 — revalidate via API interne au
    // lieu de `revalidatePath()` direct (qui no-op silencieusement en worker bg
    // sans request context). Le helper revalidateContent POST sur
    // /api/internal/revalidate qui exécute le revalidate avec contexte valide.
    // Audit indexation 2026-05-18 P0-8 — ajout `/sitemap-index.xml` (route handler
    // custom dans `app/sitemap-index.xml/route.ts`, référencé par robots.txt). Sans
    // ce path explicite, l'index racine ISR pouvait servir un cache 1h obsolète
    // après publish d'un Article tier-1. `/sitemap.xml` (Next 16 metadata convention)
    // est aussi revalidé pour la propagation côté Googlebot qui peut découvrir les
    // deux (cf. audit AGENT-01-SITEMAP-INDEX §1.1).
    //
    // P0-10 — best-effort post-transaction : un échec revalidate NE doit PAS
    // masquer la publication. L'article reste publié et sera servi via ISR 1h
    // naturellement même si le revalidate échoue.
    // V-01 P1 revalidation cascade (suite Sprint Correctif P0 2026-05-22) — pour
    // chaque ville mentionnée dans l'article, invalide les caches ISR des 5 hubs
    // ville-spécifique qui affichent les articles factory via
    // `getBlogArticlesByVille()` (cf. implantations/[region]/[ville]/page.tsx et
    // VilleServicePageTemplate). Sans cette cascade, un article fraîchement
    // publié n'apparaît sur les hubs villes qu'après expiration ISR 24h.
    //
    // Note : import dynamique pour éviter de charger les ~2150 villes
    // au module-eval (ralentit les tests throttle qui mock le worker).
    // P0 2026-07-03 — Rafraîchit la couverture ville (table `City`) pour la ville
    // ancre de ce job : recount de ses jobs publiés. Best-effort, ne throw jamais
    // (le recompute global du bouton admin reste autoritaire en secours).
    if (cgJob.anchorVilleSlug) {
      await refreshCityCoverageForSlug(cgJob.anchorVilleSlug);
    }

    const cityPaths: string[] = [];
    if (mentionedCities.length > 0) {
      // Garde mémoire (worker limité à 1 Go) : le helper lit `@/content/villes/core`
      // (champs structurels), pas les ~24 Mo de textes de `@/content/villes`.
      const { cheminsRevalidationVilles } = await import("@/server/queue/lib/chemins-villes");
      cityPaths.push(...cheminsRevalidationVilles(mentionedCities));
    }

    // Fix 2026-08-15 (D8 audit e2e) — chemin CANONIQUE de l'article via
    // resolveArticleRoute (partagé avec le ping indexing) : un guide (slug
    // `guide-*`) vit sous /fr/guides/… ; ne revalider que /fr/blog/guide-…
    // (308 → guides) ne rafraîchissait JAMAIS la vraie page. L'ancien path
    // /fr/blog/<slug> est conservé (revalidation inoffensive) pour ne rien
    // régresser ; le Set dédoublonne (news : canonique = /fr/actualites/<slug>
    // déjà présent dans la liste).
    const canonicalArticlePath = buildArticlePath({
      slug: slugEffets,
      isNews,
      templateVariant: cgJob.templateId ?? null,
    });
    const isGuideRoute = canonicalArticlePath.startsWith("/fr/guides/");
    const paths = Array.from(
      new Set([
        canonicalArticlePath,
        `/fr/blog/${slugEffets}`,
        ...(isNews ? [`/fr/actualites/${slugEffets}`, "/fr/actualites"] : []),
        "/fr/blog",
        ...(isGuideRoute ? ["/fr/guides"] : []),
        "/sitemap.xml",
        "/sitemap-index.xml",
        ...(isNews ? ["/sitemap-news.xml"] : []),
        ...cityPaths,
      ]),
    );
    // Fix 2026-08-15 (D1 audit e2e) — le logStep « Revalidate paths via internal
    // API » était écrit INCONDITIONNELLEMENT et le catch était du code mort
    // (revalidateContent ne throw jamais) : le GenerationLog affichait « succès »
    // même quand la revalidation ISR était totalement cassée en prod (secret
    // absent/faux, 401/500, timeout). Le helper retourne désormais {ok, reason} :
    // on ne loggue le succès QUE s'il est réel, et on escalade l'échec
    // (console.error + Sentry via captureWorkerError + logStepError) SANS bloquer
    // la publication (l'article est en ligne, l'ISR 1h finira par rattraper).
    const revalResult = await revalidateContent({ paths });
    if (revalResult?.ok) {
      await logStep(cgJob.id, "revalidate_path", "Revalidate paths via internal API", {
        paths,
        city_cascade_count: cityPaths.length,
        mentioned_cities: mentionedCities,
      });
    } else {
      const reason = revalResult?.reason ?? "unknown";
      console.error(
        `[publish] revalidateContent FAILED (non bloquant) for article ${article.id}: ${reason}`,
      );
      captureWorkerError(
        "publish",
        QUEUE_NAME,
        undefined,
        new Error(`revalidate_failed:${reason} (article ${article.id})`),
      );
      await logStepError(
        cgJob.id,
        "revalidate_path",
        `Revalidation ISR ÉCHOUÉE (non bloquant, rattrapage ISR ≤ 1h) : ${reason}`,
        {
          article_id: article.id,
          reason,
          paths,
        },
      );
    }

    // Sprint 9 V2 : indexing ping centralisé (IndexNow + Google Indexing) si tier-1.
    // Le helper enqueueIndexingForTier1 dédoublonne sur jobId et gate Google
    // Indexing sur flag GOOGLE_INDEXING_API_ENABLED. Réutilisé par Sprint 10
    // tier-lifecycle-worker (auto-promote CTR > seuil) → un seul code path indexing.
    //
    // P0-10 — best-effort post-transaction : l'article est déjà en DB et publié.
    // Un échec de l'enqueue d'indexation NE doit PAS rollback ni masquer la publication.
    // On log via console.warn + logStepError pour visibilité sans blast radius.
    // Fix 2026-08-15 (audit e2e) — le ping n'est plus conditionné à
    // `promoteToTier1`.
    //
    // Depuis la décision Will du 2026-06-17, TOUT article publié l'est en
    // `tier_1_indexable` : il entre au sitemap et sert `index,follow`. Ne pas
    // pinger un article sous le seuil ne le protégeait donc de rien — Google le
    // découvrait de toute façon par le sitemap — mais retardait de plusieurs jours
    // la découverte des articles concernés. Une incohérence pure : le sitemap
    // disait « indexe-moi », le ping disait « pas la peine ».
    //
    // IndexNow exige `INDEXNOW_KEY`. L'API Indexing de Google n'est JAMAIS appelée pour un
    // article (réservée à JobPosting / BroadcastEvent ; garde-fou dans `indexing/enqueue.ts`) :
    // Google passe par le sitemap et `sitemaps.submit` (éteint par défaut).
    //
    // ⚠️ À savoir pour la suite : la protection anti-doorway que `promoteToTier1`
    // était censé porter (soft-404, score < 50, doctrine) n'existe plus depuis
    // juin — ni au tier, ni désormais au ping. Rétablir un vrai tier-2 reste une
    // décision ouverte, à prendre côté doctrine d'indexation, pas ici.
    // C2 : pas de ping moteurs pour une page `noindex` (contenu non relu, retour arrière).
    // V5-4 : un article noindex pour ressemblance (ou note) n'est pas annoncé non plus.
    const tierServi = tierEffectifArticle({
      indexationTier: indexationTier as IndexationTierDb,
      isNews,
      qualityScore: article.qualityScore,
      plagiarismScore: article.plagiarismScore,
      publishedAt: article.publishedAt,
    });
    if (tierServi === "tier_1_indexable") {
      try {
        // Fix 2026-08-15 (D6 audit e2e) — le helper retourne des booléens
        // (indexnowEnqueued/googleEnqueued) qui étaient IGNORÉS : on logguait
        // « Indexing enqueued » même quand rien n'était enfilé (INDEXNOW_KEY
        // absente, Redis en échec, slug non routable). Le catch ci-dessous était
        // du code mort (le helper ne throw jamais). On journalise désormais la
        // vérité : succès (partiel) vs échec explicite.
        const indexing = await enqueueIndexingForTier1({
          articleId: article.id,
          slug: slugEffets,
          isNews,
          // Fix 2026-08-15 (D8) — signal guide pour la résolution de route.
          templateVariant: cgJob.templateId ?? null,
          origin: "content-gen",
        });
        if (indexing.indexnowEnqueued || indexing.googleEnqueued) {
          await logStep(
            cgJob.id,
            "indexnow_ping",
            `Indexing enqueued (IndexNow=${indexing.indexnowEnqueued ? "oui" : "non"}, Google=${indexing.googleEnqueued ? "oui" : "non"})`,
            {
              article_id: article.id,
              slug: slugEffets,
              is_news: isNews,
              url: indexing.url,
              indexnow_enqueued: indexing.indexnowEnqueued,
              google_enqueued: indexing.googleEnqueued,
            },
          );
        } else {
          await logStepError(
            cgJob.id,
            "indexnow_ping",
            "Indexing NON enfilé (INDEXNOW_KEY absente, Redis indisponible ou slug non routable) — article publié SANS ping",
            {
              article_id: article.id,
              slug: slugEffets,
              is_news: isNews,
              indexnow_enqueued: false,
              google_enqueued: false,
            },
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(
          `[publish] enqueueIndexingForTier1 failed (best-effort) for article ${article.id}:`,
          msg,
        );
        await logStepError(
          cgJob.id,
          "indexnow_ping",
          `enqueueIndexingForTier1 failed (best-effort): ${msg}`,
          {
            article_id: article.id,
            slug: slugEffets,
          },
        );
      }
    }

    // Sprint 12.5 V2 : fact-check Perplexity post-publish. Tous tiers, pas
    // seulement tier-1 — sert aussi à scorer les tier-2 pour décider de
    // l'auto-promote Sprint 10. Coût ~$0.005/article, idempotent.
    try {
      await getFactCheckQueue().add(
        "check",
        { articleId: article.id, contentGenJobId: cgJob.id },
        { jobId: `fact-check-${cgJob.id}` },
      );
      await logStep(cgJob.id, "fact_check_enqueue", "Fact-check Perplexity enqueued", {
        article_id: article.id,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[publish] fact-check enqueue failed for article ${article.id}:`, msg);
      await logStepError(cgJob.id, "fact_check_enqueue", `Enqueue failed: ${msg}`, {
        article_id: article.id,
      });
    }

    // Pass B fix P0-7 — Q/R post-process auto (§ 29 master prompt v1.7).
    // Pour chaque article publié qui contient des Q/R extraites (faqJson),
    // enqueue un job d'extraction qui crée une FAQ row par Q/R sous
    // /fr/faq/<slug>. Idempotent (upsert). Skeleton V1 — enrichment ≥ 300
    // mots V1.5+.
    const faqList = Array.isArray(faqJson)
      ? (faqJson as Array<{ question: string; answer: string }>)
      : null;
    // AUD-L17a — CONTENU_SANS_COPIE_FAQ_V1=true : pas de copie, la FAQ reste dans l'article.
    if (sansCopieFaqArticles() && faqList && faqList.length > 0) {
      await logStep(cgJob.id, "qa_extract", "Copie des questions sautée par réglage", {
        article_id: article.id,
        faq_count: faqList.length,
      });
    } else if (faqList && faqList.length > 0) {
      const cleanFaqs = faqList.filter(
        (f) =>
          typeof f === "object" &&
          f !== null &&
          typeof f.question === "string" &&
          typeof f.answer === "string",
      );
      try {
        await getQaExtractQueue().add(
          "extract",
          {
            articleId: article.id,
            contentGenJobId: cgJob.id,
            articleSlug: slugEffets,
            articleTitle: title,
            ...(cgJob.anchorVilleSlug ? { anchorVilleSlug: cgJob.anchorVilleSlug } : {}),
            ...(cgJob.anchorRegionSlug ? { anchorRegionSlug: cgJob.anchorRegionSlug } : {}),
            faqs: cleanFaqs,
          },
          { jobId: `qa-extract-${cgJob.id}` },
        );
        await logStep(cgJob.id, "qa_extract", "Q/R extraction enqueued post-publish", {
          article_id: article.id,
          faq_count: cleanFaqs.length,
        });
      } catch (err) {
        // Coupure Redis : l'article est en ligne, on ne fait pas échouer le job.
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`[publish] qa-extract enqueue failed for article ${article.id}:`, msg);
        await logStepError(cgJob.id, "qa_extract", `Enqueue failed: ${msg}`, {
          article_id: article.id,
        });
      }
    }

    // Sprint Final P1-14 — Release global keyword lock Redis. Le lock a été
    // acquis par content-gen-worker juste avant l'appel LLM (Fl-08 multi-campagnes
    // parallèles). Best-effort : un échec release n'impacte pas la publication —
    // le TTL de 30 min garantit auto-expire de toute façon. Source du keyword :
    // outputJsonRaw.primaryKeyword (écrit par tous les generators), fallback sur
    // inputPayload.primaryKeyword (rétro-compat articles antérieurs).
    const keywordToRelease =
      typeof output["primaryKeyword"] === "string"
        ? (output["primaryKeyword"] as string)
        : primaryKeyword;
    if (keywordToRelease) {
      try {
        await releaseKeywordLock(keywordToRelease);
      } catch (err) {
        // releaseKeywordLock ne throw pas (catché en interne), mais double-safety.
        console.warn(
          `[publish] releaseKeywordLock failed (TTL will auto-expire) for "${keywordToRelease}":`,
          err instanceof Error ? err.message : String(err),
        );
      }
    }

    // C44 lot 2 (R7) : trace de chaque publication automatique du blog, sans relecture humaine.
    if (blogAuto) {
      await logStep(
        cgJob.id,
        "publish",
        "Publication automatique du blog (sans relecture humaine, fond validé)",
        { publication_auto_blog: true, article_id: article.id, content_type: cgJob.contentType },
      );
    }
    await logStep(cgJob.id, "publish", "Publish pipeline complete", {
      article_id: article.id,
      tier: indexationTier,
      slug: slugEffets,
      is_news: isNews,
      ...(keywordToRelease ? { keyword_lock_released: keywordToRelease } : {}),
    });
    console.log(
      `[publish] article ${article.id} published (tier=${indexationTier}, slug=${slugEffets}, isNews=${isNews})`,
    );
  };

  // #1 2026-06-14 — Idempotence : si un Article a déjà été créé pour ce job
  // (re-publish / retry BullMQ après échec partiel d'une étape post-insert), on
  // NE recrée PAS (Article.create n'est pas idempotent → violerait l'unique slug
  // et créerait un doublon). On court-circuite proprement. `existingArticle` est
  // déjà résolu en tête de pipeline (cf. gate fact-check / P0-3).
  if (existingArticle) {
    // Statut et slug RÉELS de l'article : seuls les effets d'un article `published` sont
    // rejoués (un brouillon, archivé ou retiré ne doit pas être revalidé/pingué/indexé).
    if (existingArticle.status !== "published") {
      await logStep(
        cgJob.id,
        "publish",
        `Article existant au statut « ${existingArticle.status} » — effets post-publication non rejoués`,
        { article_id: existingArticle.id, status: existingArticle.status },
      );
      return;
    }
    const slugReel = existingArticle.translations[0]?.slug ?? slugCandidate;
    await logStep(cgJob.id, "publish", "Article déjà publié pour ce job — skip (idempotent)", {
      article_id: existingArticle.id,
      slug: slugReel,
    });
    await prisma.contentGenJob
      .update({
        where: { id: cgJob.id },
        data: { status: "published", outputBlogPostId: existingArticle.id, errorMessage: null },
      })
      .catch(() => undefined);
    // Constat 3 — la relance rejoue revalidation, indexation, fact-check et QA.
    await effetsPostPublication(existingArticle, existingArticle.indexationTier, slugReel);
    return;
  }

  // Article + Translation insert (transaction)
  // Décision Will 2026-06-17 (audit indexation) : tout contenu GÉNÉRÉ + PUBLIÉ doit
  // être automatiquement indexable. La publication n'a lieu qu'après les gates qualité
  // (auto-publish ≥ seuil / approbation), donc un article publié est par définition
  // éligible à l'index → `tier_1_indexable` systématique (plus de naissance noindex).
  // (`promoteToTier1` reste loggué pour la traçabilité mais ne gate plus le tier.)
  //
  // P4 ÉLAGAGE (décision Will 2026-06-21) : on NE pose PLUS `promotedAt` au publish.
  // La NAISSANCE en tier-1 est conservée (ci-dessus), mais on laisse le worker
  // content-tier-lifecycle DÉMOTER les sous-performants CHRONIQUES (âge ≥ 30j,
  // CTR < 1 %, impressions ≥ 100 → tier-2 noindex, la page reste EN LIGNE via
  // URL_UPDATED). Évite le gonflement d'index à l'échelle (risque HCU) sans
  // toucher la naissance tier-1. `promotedAt` retrouve sa sémantique d'origine
  // (« protégé manuellement par l'éditeur ») pour un futur bouton admin « épingler ».
  // ⚠️ INERTE tant que les creds GSC (`GSC_OAUTH_*`/`GSC_PROPERTY_URL`) sont absents
  // du worker : la source CTR renvoie `null` → le lifecycle noop. Brancher GSC =
  // prérequis opérationnel pour activer réellement l'élagage.
  //
  // Fix 2026-08-15 (D2 audit e2e) — CLARIFICATION : le tier calculé EN AMONT
  // (gen-worker `finalIndexationTier` : soft-404 → tier_3, score < seuil →
  // tier_2 ; improver idem) est DÉLIBÉRÉMENT ignoré ici depuis le 2026-06-17
  // (décision Will ci-dessus). `promoteToTier1` transporté par le payload ne
  // gate plus RIEN au niveau du tier : il ne sert plus qu'à la traçabilité et
  // au gate du ping indexing plus bas. Les gardes de tier amont sont donc
  // mortes côté publication — c'est VOULU (doctrine tout-indexable), mais les
  // LOGS doivent le dire (cf. logStep « Tier amont ignoré » après l'insert) au
  // lieu d'annoncer une publication tier-2/noindex qui n'existe pas.
  // C2 (2026-11) : seul un contenu relu par un humain naît indexable ; un contenu non relu
  // (possible uniquement en retour arrière explicite) naît `noindex,follow`.
  // Dernier filet SANS relecture humaine (on n'arrive ici sans `reviewedBy` que relecture levée dans
  // la console) : question fermée au vérificateur sur le texte entier. Posée après toutes les autres
  // gardes, pour ne payer que ce qui partirait. Une personne qui approuve n'est jamais retenue.
  if (!review.reviewedBy) {
    // Import différé : le client du vérificateur (et ses dépendances) n'est chargé qu'ici.
    const { retenueParQuestionFinale } =
      await import("@/server/content-gen/quality/question-finale-io");
    const motif = await retenueParQuestionFinale({
      jobId: cgJob.id,
      contentType: cgJob.contentType,
      output,
      inputPayload: cgJob.inputPayload,
      textesFinaux: [title, metaTitle, metaDescription, directAnswer ?? "", bodyHtml],
    });
    if (motif) {
      // La question dure : une personne a pu décider entre-temps. La fiche n'est retenue que si
      // personne ne l'a signée (condition dans la base, pas sur la lecture du début).
      const retenue = await prisma.reviewQueue.updateMany({
        where: { id: reviewQueueId, reviewedBy: null, status: { in: ["approved", "promoted_t1"] } },
        data: {
          status: "pending",
          reviewNotes: [review.reviewNotes?.slice(0, 500), motif]
            .filter(Boolean)
            .join("\n")
            .slice(0, 2000),
        },
      });
      // Rendu dans tous les cas : une publication rejouée le réserve de nouveau.
      if (intentionReservee) await libererIntentionReelle(cgJob.id, intentionReservee);
      if (retenue.count === 0) {
        // Approuvée par une personne : sa mise en file a été ignorée (cette tâche est en cours),
        // on rejoue donc depuis la base, où la question n'est plus posée. Écartée : rien à défaire.
        if (await estApprouveeParUnHumain(reviewQueueId)) {
          return executePublishPipeline(job, publishState);
        }
        return;
      }
      await logStepError(cgJob.id, "validation", `Publication refusée : ${motif}`, {
        question_finale: true,
      });
      if (
        !(await retenirJobSiInchange(cgJob, reviewQueueId, {
          status: "needs_review",
          errorMessage: "question_finale",
        }))
      )
        return;
      rafraichirPastillesConsole();
      return;
    }
  }

  const indexationTier = tierNaissancePublication({
    reviewedBy: review.reviewedBy,
    doubleConditionPlan365Verifiee: doubleConditionVerifiee,
    doubleConditionArticleVerifiee: doubleConditionArticle,
  });

  // Sprint A-suite P6 — Item 3. Log correlationId pour traçabilité end-to-end.
  if (cgJob.correlationId) {
    console.log("[publish] correlationId=", cgJob.correlationId, "jobId=", cgJob.id);
  }
  await logStep(cgJob.id, "publish", "Publish pipeline start", {
    review_queue_id: reviewQueueId,
    promote_to_tier_1: promoteToTier1,
    content_type: cgJob.contentType,
    target_search_intent: cgJob.targetSearchIntent,
    is_news: isNews,
    slug_candidate: slugCandidate,
    ...(cgJob.correlationId ? { correlationId: cgJob.correlationId } : {}),
  });

  // Catégorisation (2026-06-16) : catégorie de blog dérivée du secteur de service
  // du job (propagé depuis la campagne) + tags générés par le LLM à persister.
  const resolvedCategoryId = await resolveCategoryIdForSector(cgJob.serviceSector);
  const generatedTags: string[] = Array.isArray((output as { tags?: unknown }).tags)
    ? ((output as { tags?: unknown }).tags as unknown[])
        .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
        .slice(0, 8)
    : [];

  // F122 (19/12/2026) : les nouveaux articles reprennent des photos Unsplash (décision de la
  // direction, elle remplace la règle v3.4). 2 photos au plus dans le corps, jamais celle de
  // l'en-tête, même interrupteur que l'en-tête (`HERO_PHOTOS_LEGACY=false` les coupe).
  // Calculé APRÈS la détection des liens et des citations (qui tourne sur `bodyHtml` brut : les
  // liens de crédit Unsplash ne sont jamais comptés comme des citations). Best-effort : corps
  // inchangé si Unsplash est indisponible ; un corps qui porte déjà des photos (rejeu) n'en reçoit
  // pas d'autres. Un rafraîchissement ne cherche pas de photo : il reprend celles de l'ancien corps (F130).
  const bodyHtmlWithImages =
    heroPhotosActif() && !refreshArticleId
      ? await injectBodyImages(bodyHtml, {
          jobId: cgJob.id,
          contentType: cgJob.contentType,
          topicHint: primaryKeyword ?? title,
          maxImages: 2,
          ...(heroImageFilePath ? { heroImageUrl: heroImageFilePath } : {}),
        }).catch(() => bodyHtml)
      : // F130 — refresh : le corps neuf n'a pas de photos ; on reprend celles de l'ancien corps
        // (au plus 2, alt et crédit intacts), sans nouvelle recherche. Échec = corps inchangé.
        refreshArticleId
        ? reinsererPhotosAnciennes(bodyHtml, refreshAncienCorps, {
            heroImageUrls: [heroImageFilePath, refreshImageEnTete],
          })
        : bodyHtml;
  // Liens internes profonds vers d'autres articles tier-1 (maillage thématique),
  // après les images. Best-effort, sur la même chaîne persistée. Internal links
  // → n'affecte pas la détection de citations (qui tourne sur `bodyHtml` brut).
  const bodyHtmlForPersist = await injectDeepArticleLinks(bodyHtmlWithImages, {
    currentSlug: slugCandidate,
    locale: "fr",
  });

  const article = await prisma.$transaction(async (tx) => {
    // Régénération en place (refreshArticleId présent) → UPDATE de l'article
    // existant : on NE touche PAS status/publishedAt/indexationTier/promotedAt
    // (l'article reste publié, même tier, même date d'origine ; updatedAt posé
    // auto via @updatedAt). Les champs « best-effort » du generator gardent leur
    // valeur d'origine s'ils ne sont pas reproduits (spreads conditionnels, comme
    // au create) — body/title/metaTitle sont toujours réécrits (cœur du refresh).
    const a = refreshArticleId
      ? await tx.article.update({
          where: { id: refreshArticleId },
          data: {
            ...(readingTimeMinutes !== null ? { readingTime: readingTimeMinutes } : {}),
            // V5-4 : une note sous le seuil n'écrase pas une note stockée au-dessus (l'article sortirait du plan).
            ...(cgJob.qualityScore !== null &&
            !(
              refreshNoteStockee !== null &&
              refreshNoteStockee >= BLOG_SITEMAP_MIN_QUALITY_SCORE &&
              cgJob.qualityScore < BLOG_SITEMAP_MIN_QUALITY_SCORE
            )
              ? { qualityScore: cgJob.qualityScore }
              : {}),
            ...(cgJob.seoScore !== null ? { seoScore: cgJob.seoScore } : {}),
            ...(cgJob.readabilityScore !== null
              ? { readabilityScore: cgJob.readabilityScore }
              : {}),
            // V5-4 : un rafraîchissement ne recopie qu'une ressemblance sous la barrière : un article passé en
            // noindex peut ainsi en sortir une fois réécrit, mais un article indexé n'y bascule jamais.
            ...(cgJob.plagiarismScore !== null &&
            Number(cgJob.plagiarismScore) <= BARRIERE_RESSEMBLANCE_MAX
              ? { plagiarismScore: cgJob.plagiarismScore }
              : {}),
            ...(cgJob.editorialScore !== null ? { editorialScore: cgJob.editorialScore } : {}),
            generatedByJobId: cgJob.id,
            ...(cgJob.campaignId ? { campaignId: cgJob.campaignId } : {}),
            ...(resolvedCategoryId ? { categoryId: resolvedCategoryId } : {}),
            ...(directAnswer ? { directAnswer } : {}),
            ...(faqJson ? { faqJson: faqJson as never } : {}),
            ...(keyTakeaway ? { keyTakeaway } : {}),
            ...(expertQuote
              ? {
                  expertQuoteName: expertQuote.name,
                  expertQuoteTitle: expertQuote.title,
                  expertQuoteText: expertQuote.text,
                }
              : {}),
            templateVariant: cgJob.templateId ?? null,
            searchIntent: cgJob.targetSearchIntent,
            isNews,
            ...(isNews && rssSourceUrl ? { newsSourceUrl: rssSourceUrl } : {}),
            ...(isNews && rssSourceName ? { newsSourceName: rssSourceName } : {}),
            ...(mentionedCities.length > 0 ? { mentionedCities } : {}),
            ...(kbChunkIds.length > 0 ? { kbChunkIds } : {}),
            ...(heroImageFilePath ? { featuredImage: heroImageFilePath } : {}),
            ...(heroImageAlt ? { featuredImageAltFr: heroImageAlt } : {}),
            ...(heroPhotographerName
              ? { featuredImagePhotographerName: heroPhotographerName }
              : {}),
            ...(heroPhotographerUrl ? { featuredImagePhotographerUrl: heroPhotographerUrl } : {}),
            ...(outlineSimhash ? { outlineSimhash } : {}),
            ...(topicFingerprint ? { topicFingerprint } : {}),
          },
        })
      : await tx.article.create({
          data: {
            status: "published",
            publishedAt: new Date(),
            ...(readingTimeMinutes !== null ? { readingTime: readingTimeMinutes } : {}),
            indexationTier,
            ...(cgJob.qualityScore !== null ? { qualityScore: cgJob.qualityScore } : {}),
            ...(cgJob.seoScore !== null ? { seoScore: cgJob.seoScore } : {}),
            ...(cgJob.readabilityScore !== null
              ? { readabilityScore: cgJob.readabilityScore }
              : {}),
            ...(cgJob.plagiarismScore !== null ? { plagiarismScore: cgJob.plagiarismScore } : {}),
            ...(cgJob.editorialScore !== null ? { editorialScore: cgJob.editorialScore } : {}),
            // P4 (2026-06-21) — `promotedAt` N'EST PLUS posé au publish (cf. bloc tier
            // ci-dessus) : la naissance tier-1 est conservée mais l'article devient
            // éligible à la démotion par performance (lifecycle CTR). Reste null →
            // réservé à une future protection éditoriale manuelle.
            generatedByJobId: cgJob.id,
            // P0-6 — Traçabilité directe campagne → article.
            ...(cgJob.campaignId ? { campaignId: cgJob.campaignId } : {}),
            // Catégorisation 2026-06-16 — catégorie de blog dérivée du serviceSector du job.
            ...(resolvedCategoryId ? { categoryId: resolvedCategoryId } : {}),
            ...(directAnswer ? { directAnswer } : {}),
            ...(faqJson ? { faqJson: faqJson as never } : {}),
            // Refonte templates 2026-06-22 — point clé + avis d'expert interne.
            ...(keyTakeaway ? { keyTakeaway } : {}),
            ...(expertQuote
              ? {
                  expertQuoteName: expertQuote.name,
                  expertQuoteTitle: expertQuote.title,
                  expertQuoteText: expertQuote.text,
                }
              : {}),
            templateVariant: cgJob.templateId ?? null,
            searchIntent: cgJob.targetSearchIntent,
            isNews,
            ...(isNews && rssSourceUrl ? { newsSourceUrl: rssSourceUrl } : {}),
            ...(isNews && rssSourceName ? { newsSourceName: rssSourceName } : {}),
            // Sprint S+2 City Domination — Phase C strat ville (hotfix audit
            // 2026-05-18). Sans ce spread, l'Article était inséré avec
            // mentioned_cities=[] (default Prisma) → hub ville getBlogArticlesByVille
            // retournait [] même pour villes explicitement mentionnées par le
            // generator (forceInclude=anchorVilleSlug landing-ville). Désormais
            // câblé : les villes extraites/forcées sont persistées en DB et
            // l'index GIN articles_mentioned_cities_idx permet le filter
            // performant côté hub ville.
            ...(mentionedCities.length > 0 ? { mentionedCities } : {}),
            // E7 (traçabilité AI-Act) — IDs des entrées KB injectées via kbRetrieve()
            // (source: GeneratorOutput.kbEntryIds). Default schema = [] si vide.
            ...(kbChunkIds.length > 0 ? { kbChunkIds } : {}),
            // B.6 P0-4 — Hero image image-bank (URL filePath ou null si pas de match).
            ...(heroImageFilePath ? { featuredImage: heroImageFilePath } : {}),
            // VIS-08 — Alt sémantique hero (FR ; EN miroir non requis, locale FR canonique).
            ...(heroImageAlt ? { featuredImageAltFr: heroImageAlt } : {}),
            // Unsplash hero (Option A 2026-06-16) — attribution CGU §6 (Unsplash only).
            ...(heroPhotographerName
              ? { featuredImagePhotographerName: heroPhotographerName }
              : {}),
            ...(heroPhotographerUrl ? { featuredImagePhotographerUrl: heroPhotographerUrl } : {}),
            // B.7 P0-6 — Outline SimHash (couche dedup 3, persiste pour future comparaison).
            ...(outlineSimhash ? { outlineSimhash } : {}),
            // #2 2026-06-14 — Fingerprint sémantique (dedup cross-entry topic).
            ...(topicFingerprint ? { topicFingerprint } : {}),
          },
        });

    // Régénération en place — on purge d'abord les liens de tags existants pour
    // refléter la nouvelle taxonomie (sinon d'anciens tags survivent au refresh).
    if (refreshArticleId) {
      await tx.articleTagOnArticle.deleteMany({ where: { articleId: a.id } });
    }

    // Catégorisation 2026-06-16 — persiste les tags générés par le LLM
    // (upsert ArticleTag par slug puis liens article↔tag). Fail-soft.
    if (generatedTags.length > 0) {
      // Course entre deux jobs qui créent la même étiquette : un `upsert` concurrent
      // lève P2002 et ANNULE la transaction entière. `createMany skipDuplicates`
      // (ON CONFLICT DO NOTHING) puis relecture par slug : jamais d'erreur d'unicité.
      const parSlug = new Map<string, string>();
      for (const name of generatedTags) {
        const tagSlug = slugify(name);
        if (tagSlug && !parSlug.has(tagSlug)) parSlug.set(tagSlug, name);
      }
      let tagIds: string[] = [];
      if (parSlug.size > 0) {
        await tx.articleTag.createMany({
          data: [...parSlug].map(([slug, name]) => ({ slug, nameFr: name, nameEn: name })),
          skipDuplicates: true,
        });
        const tags = await tx.articleTag.findMany({
          where: { slug: { in: [...parSlug.keys()] } },
          select: { id: true },
        });
        tagIds = tags.map((t) => t.id);
      }
      if (tagIds.length > 0) {
        await tx.articleTagOnArticle.createMany({
          data: tagIds.map((tagId) => ({ articleId: a.id, tagId })),
          skipDuplicates: true,
        });
      }
    }

    // Translation FR (en V1 — EN exclu doctrine v1.2).
    // Régénération : UPDATE la traduction existante. Slug PRÉSERVÉ par défaut
    // (URL stable → zéro 301). Si le generator a produit un slug DIFFÉRENT, on
    // effectue un vrai rename HISTORISÉ dans la même transaction : l'ancien slug
    // est écrit dans ArticleSlugHistory (helper SSOT idempotent) AVANT l'update
    // → les routes publiques redirigent l'ancienne URL en 301 au lieu d'un 404.
    if (refreshArticleId) {
      if (refreshSlugChanged) {
        await recordSlugChange(
          {
            articleId: a.id,
            oldSlug: refreshPreservedSlug!,
            newSlug: regeneratedSlug,
            locale: "fr",
            reason: `refresh_regen:${cgJob.id}`,
          },
          tx,
        );
      }
      await tx.articleTranslation.update({
        where: { id: refreshTranslationId! },
        data: {
          title,
          ...(refreshSlugChanged ? { slug: regeneratedSlug } : {}),
          body: bodyHtmlForPersist,
          // Rafraîchissement : un bodyText vide écrase l'ancien (sinon le rattrapage
          // vectoriserait l'ancien texte alors que la publication a vu le nouveau HTML).
          bodyText: bodyText || null,
          metaTitle: metaTitle || null,
          ...(metaDescription ? { metaDescription } : {}),
          // Chapô : rempli depuis la meta-description si vide (audit B, 2026-11-26).
          ...(metaDescription && !isNews && !refreshExcerptExistant
            ? { excerpt: metaDescription }
            : {}),
        },
      });
    } else {
      await tx.articleTranslation.create({
        data: {
          articleId: a.id,
          locale: "fr",
          title,
          slug: slugCandidate,
          body: bodyHtmlForPersist,
          ...(bodyText ? { bodyText } : {}),
          metaTitle: metaTitle || null,
          ...(metaDescription ? { metaDescription } : {}),
          // Chapô : sans lui la page n'affiche aucun résumé sous le titre. On part de la
          // meta-description (pas de la réponse directe, déjà dans « Réponse rapide »).
          // Pas pour une actualité : son TL;DR dérive de l'excerpt (doublon sinon).
          ...(metaDescription && !isNews ? { excerpt: metaDescription } : {}),
          // wordCount n'est pas persisté : article_translations n'a pas de colonne
          // word_count ; les pages /blog et /actualites le recalculent à la volée
          // depuis le body (et le JSON-LD le reçoit via wordCount ci-dessous).
        },
      });
    }

    // Lien retour ContentGenJob. Création d'un article pour un job non annulé à la lecture :
    // si le job a été annulé depuis, `count === 0`, on lève DANS la transaction et l'article
    // est défait (rien n'est publié).
    const donneesPubliees = {
      status: "published" as const,
      outputBlogPostId: a.id,
      completedAt: new Date(),
      // Publié : l'ancien motif (« relecture obligatoire », report…) n'est plus affiché.
      errorMessage: null,
    };
    if (!existingArticle && cgJob.status !== "cancelled") {
      const lie = await tx.contentGenJob.updateMany({
        where: { id: cgJob.id, status: { notIn: ["cancelled", ...STATUTS_JOB_EN_COURS] } },
        data: donneesPubliees,
      });
      if (lie.count === 0) throw new JobAnnuleError(cgJob.id);
    } else {
      await tx.contentGenJob.update({ where: { id: cgJob.id }, data: donneesPubliees });
    }

    return a;
  });

  // Fix 2026-08-15 (D4) — la transaction a commité : l'article EST publié
  // (create ou refresh). Le slot journalier est définitivement consommé, même
  // si une étape best-effort ci-dessous échoue.
  publishState.published = true;

  await logStep(cgJob.id, "article_insert", "Article + ArticleTranslation FR inserted", {
    article_id: article.id,
    tier: indexationTier,
    slug: slugCandidate,
    is_news: isNews,
    // Fix 2026-08-15 (D2c) — traçabilité : promoteToTier1 est loggué à côté du
    // tier réellement appliqué pour rendre visible l'écart doctrine amont/aval.
    promote_to_tier_1: promoteToTier1,
  });

  // Fix 2026-08-15 (D2c) — mention EXPLICITE en console quand l'amont avait
  // demandé tier-2 (promoteToTier1=false : score < seuil, soft-404, doctrine…)
  // mais que l'article part quand même INDEXABLE (décision Will 2026-06-17
  // « tout contenu publié = indexable », cf. bloc indexationTier ci-dessus).
  // Sans cette ligne, le GenerationLog laissait croire à une publication
  // noindex alors que l'article entrait dans le sitemap.
  if (!promoteToTier1 && indexationTier === "tier_1_indexable") {
    await logStep(
      cgJob.id,
      "publish",
      "⚠️ Tier amont ignoré : promoteToTier1=false mais article publié tier_1_indexable (décision Will 2026-06-17 tout-indexable)",
      {
        article_id: article.id,
        tier_applied: indexationTier,
        promote_to_tier_1: false,
      },
    );
  }

  // Sprint External Links Database 2026-05-22 — Validation + tracking usage.
  // Best-effort post-publish : NE BLOQUE PAS la publication même si validation échoue
  // (l'article est déjà inséré). Logge un warning + update needs_review pour Will.
  try {
    const rawSelectedIds = output["selectedExternalLinkIds"];
    const selectedIds: string[] = Array.isArray(rawSelectedIds)
      ? rawSelectedIds.filter((s): s is string => typeof s === "string" && s.length > 0)
      : [];

    const detection = detectHallucinations(bodyHtml);
    const externalLinkCount = detection.valid.length + detection.hallucinated.length;
    const hasEnoughExternalLinks = externalLinkCount >= 2;
    const noHallucinations = detection.hallucinated.length === 0;

    await logStep(
      cgJob.id,
      "external_links_validation",
      `External links : ${externalLinkCount} total (valid=${detection.valid.length}, halluciné=${detection.hallucinated.length})`,
      {
        external_link_count: externalLinkCount,
        valid_count: detection.valid.length,
        hallucinated_count: detection.hallucinated.length,
        selected_count: selectedIds.length,
        has_enough_external_links: hasEnoughExternalLinks,
        no_hallucinations: noHallucinations,
        hallucinated_sample: detection.hallucinated.slice(0, 5),
      },
    );

    // Tracking usage : on incrémente sur la base de l'union (IDs sélectionnés par
    // selectExternalLinks + IDs valides détectés dans le body). Si validation
    // partielle, on alimente la rotation tout de même (le lien a bien été cité).
    const linksToTrack = Array.from(new Set([...selectedIds, ...detection.valid]));
    if (linksToTrack.length > 0) {
      await trackExternalLinksUsage(linksToTrack);
    }

    // Chantier 2026-06-22 — persiste les citations structurées à partir des liens
    // RÉELLEMENT présents dans le body (detection.valid, déjà filtrés contre le
    // catalogue → zéro citation inventée). Alimente le bloc « Sources & méthodologie »
    // + le JSON-LD isBasedOn (ces tables n'avaient aucun writer jusqu'ici → vides).
    const citationResult = await persistArticleCitations({
      articleId: article.id,
      jobId: cgJob.id,
      linkIds: detection.valid,
      bodyHtml,
    });
    await logStep(
      cgJob.id,
      "citations_persist",
      `Citations structurées persistées : ${citationResult.persisted}`,
      { persisted: citationResult.persisted, source_link_ids: detection.valid.slice(0, 10) },
    );
  } catch (err) {
    // Best-effort : on ne re-throw pas. Le worker continue.
    console.warn(
      "[publish] external_links_validation failed (non-blocking):",
      err instanceof Error ? err.message : String(err),
    );
  }

  // V-09 P6 2026-05-22 — Couche 4 dedup : embedding OpenAI text-embedding-3-large.
  // Best-effort post-publish : ne JAMAIS bloquer la publication sur cet appel.
  // Default OPENAI_EMBEDDINGS_ENABLED=false → no-op silent (zero cost).
  // Quand activé en prod, persiste articles.embedding (vector 1536) pour les
  // comparaisons cosine futures (similarity-monitor + dedup pre-publish v2).
  {
    const embeddingResult = await persistArticleEmbedding(prisma, {
      articleId: article.id,
      title,
      ...(metaDescription ? { metaDescription } : {}),
      ...(bodyText ? { bodyText } : {}),
      bodyHtml: bodyHtmlForPersist,
      // B06 : la porte compare contre `embedding_voyage` ; OpenAI n'est plus utilisé.
      provider: "voyage",
    });
    await logStep(
      cgJob.id,
      "embedding_persist",
      embeddingResult.persisted
        ? `Embedding persisted (${embeddingResult.tokensUsed} tokens, ${embeddingResult.dimensions} dims)`
        : `Embedding skipped (${embeddingResult.reason})`,
      {
        persisted: embeddingResult.persisted,
        reason: embeddingResult.reason,
        ...(embeddingResult.tokensUsed !== undefined
          ? { tokens_used: embeddingResult.tokensUsed }
          : {}),
        ...(embeddingResult.dimensions !== undefined
          ? { dimensions: embeddingResult.dimensions }
          : {}),
      },
    );
  }

  // B.4 P1.5 — Log provenance LLM pour conformite AI Act art. 50.
  // Fire-and-forget : echec non-bloquant.
  {
    const totalCostUsd = typeof output.totalCostUsd === "number" ? output.totalCostUsd : 0;
    const totalTokens = typeof output.totalTokens === "number" ? output.totalTokens : 0;
    // Approximation input/output : LLM typique ~30% output / 70% input.
    const inputTokens = Math.round(totalTokens * 0.7);
    const outputTokens = totalTokens - inputTokens;
    const providerKey = typeof output.providerKey === "string" ? output.providerKey : "openai";
    const modelId = typeof output.modelId === "string" ? output.modelId : cgJob.contentType;
    // P0-3 AI Act art. 50 — Hash réel du prompt LLM (via GeneratorOutput.promptHash).
    // Fallback sur hash technique pour articles antérieurs au fix (rétrocompat).
    const rawPromptHash = (cgJob.outputJsonRaw as Record<string, unknown> | null)?.promptHash;
    const promptHash =
      typeof rawPromptHash === "string" && rawPromptHash.length === 64
        ? rawPromptHash
        : hashPrompt(`${cgJob.contentType}:${cgJob.id}:${article.id}`);
    // Version du guide de la GÉNÉRATION (jamais la version courante).
    const guide = (cgJob.outputJsonRaw as { guideConviction?: { version?: unknown } } | null)
      ?.guideConviction?.version;
    await logProvenance({
      articleId: article.id,
      step: "publish",
      provider: providerKey,
      model: modelId,
      promptHash,
      inputTokens,
      outputTokens,
      cacheReadInputTokens: 0,
      costUsd: totalCostUsd,
      ...(typeof guide === "string" ? { guideVersion: guide } : {}),
    });
  }

  // JSON-LD NewsArticle (Sprint 5 wire) — stocké pour usage downstream
  if (isNews && rssSourceUrl && rssSourceName) {
    const jsonLd = enrichOutputWithNewsArticleJsonLd({
      title,
      metaDescription,
      slug: slugCandidate,
      publishedAt: article.publishedAt ?? new Date(),
      rssSourceUrl,
      rssSourceName,
      ...(wordCount !== null ? { wordCount } : {}),
      ...(readingTimeMinutes !== null ? { readingTimeMinutes } : {}),
    });
    // V1 : log JSON-LD prêt — la page Article publique (V1.5+) le lit via
    // helper côté generateMetadata(). V1 = stocké dans GenerationLog audit trail.
    await logStep(
      cgJob.id,
      "json_ld_news_article",
      "NewsArticle JSON-LD prêt pour injection <head>",
      jsonLd as Record<string, unknown>,
    );
  }

  // V5-4 : le tier qui sert la page est celui STOCKÉ (un rafraîchissement ne le modifie pas).
  await effetsPostPublication(article, article.indexationTier, slugCandidate);
}

/**
 * P1 fix audit content-gen 2026-06-05 (A-P1-03) — marque le ContentGenJob
 * `failed` quand le pipeline de publication échoue de façon inattendue.
 *
 * Avant ce patch, si la `$transaction` Article throwait (slug dupliqué, FK
 * manquant) ou si un throw survenait avant l'update final, le job restait
 * bloqué indéfiniment en `publishing` / `approved` (état fantôme compté « en
 * cours »), le handler BullMQ `failed` ne touchant jamais la DB.
 *
 * Garde-fou `updateMany` avec filtre de statut : on ne flippe QUE les états de
 * publication en cours → un job déjà `published` (race retry réussi) ou
 * `quarantined_*` n'est jamais écrasé. Un retry BullMQ ultérieur qui réussit
 * re-passe le job en `published` (transaction publish), donc l'état `failed`
 * est auto-réparant. Best-effort : un échec de ce marquage ne masque pas
 * l'erreur d'origine (re-throw conservé par l'appelant).
 *
 * Le ciblage se fait en UNE requête via la relation inverse `reviewQueue`
 * (pas de findUnique préalable) pour ne pas dupliquer la lecture déjà faite
 * par le pipeline.
 */
async function markPublishJobFailed(reviewQueueId: string, errMsg: string): Promise<void> {
  try {
    await prisma.contentGenJob.updateMany({
      where: {
        reviewQueue: { id: reviewQueueId },
        status: { in: ["approved", "publishing", "needs_review"] },
      },
      data: { status: "failed", errorMessage: errMsg.slice(0, 500), completedAt: new Date() },
    });
  } catch (e) {
    console.warn(
      `[publish] could not mark job failed for review ${reviewQueueId}:`,
      e instanceof Error ? e.message : String(e),
    );
  }
}

/** Statuts d'un job en cours de (re)génération : sans article, sa fiche ne se publie pas. */
const STATUTS_JOB_EN_COURS: ReadonlyArray<ContentGenJobStatus> = [
  "queued",
  "running",
  "generating_text",
  "generating_image",
  "running_qa",
  "quality_improving",
];

/**
 * Pose le statut de retenue (`needs_review`, `quarantined_factcheck`) sur le job SEULEMENT s'il a
 * encore le statut lu à l'entrée. Une annulation survenue pendant la porte n'est pas écrasée :
 * la fiche repasse `pending` et l'appelant sort sans publier.
 */
async function retenirJobSiInchange(
  cgJob: { id: string; status: ContentGenJobStatus },
  reviewQueueId: string,
  data: { status: ContentGenJobStatus; errorMessage: string; completedAt?: Date },
): Promise<boolean> {
  const r = await prisma.contentGenJob.updateMany({
    where: { id: cgJob.id, status: cgJob.status },
    data,
  });
  if (r.count > 0) return true;
  await logStep(
    cgJob.id,
    "publish",
    "Publication abandonnée : le statut du job a changé pendant les contrôles (annulation ou relance)",
    { issue: "statut_change", attendu: cgJob.status, review_queue_id: reviewQueueId },
  );
  await retirerFicheApprouvee(reviewQueueId, "pending", "[job modifié pendant les contrôles]", [
    "approved",
    "promoted_t1",
  ]);
  return false;
}

/** Une fiche repasse « à relire » : les pastilles de la console se recalculent (jamais bloquant). */
function rafraichirPastillesConsole(): void {
  void revalidateContent({ tags: [ETIQUETTE_COMPTEURS], purgeEdge: false }).catch(() => undefined);
}

/**
 * Constat 8 (audit CG 2026-12-16) — une sortie de publication qui ne publie pas
 * laissait la fiche « approved » : le rattrapage la ré-enfilait en boucle. On la
 * remet « pending » (ou « rejected » pour un doublon) avec la cause en note.
 * Garde `status: "approved"` : on n'écrase jamais une décision humaine plus récente.
 */
async function retirerFicheApprouvee(
  reviewQueueId: string,
  statut: "pending" | "rejected",
  cause: string,
  depuis: ReadonlyArray<"approved" | "promoted_t1"> = ["approved"],
): Promise<void> {
  try {
    const remise = await prisma.reviewQueue.updateMany({
      where: { id: reviewQueueId, status: { in: [...depuis] } },
      data: { status: statut, reviewNotes: cause.slice(0, 500) },
    });
    // « Publier malgré le score » : la fiche n'est pas publiée, la marque ne doit pas dire « forcé ».
    if (remise?.count > 0) {
      await retirerMarqueForcageSousSeuil(reviewQueueId);
      if (statut === "pending") rafraichirPastillesConsole();
    }
  } catch (e) {
    console.warn(
      `[publish] could not reset review ${reviewQueueId}:`,
      e instanceof Error ? e.message : String(e),
    );
  }
}

/** Retire la clé `forcageSousSeuil` de la sortie du job de la fiche (sans effet si absente). */
async function retirerMarqueForcageSousSeuil(reviewQueueId: string): Promise<void> {
  try {
    const fiche = await prisma.reviewQueue.findUnique({
      where: { id: reviewQueueId },
      select: { jobId: true },
    });
    if (!fiche) return;
    await prisma.$transaction(async (tx) => {
      const job = await tx.contentGenJob.findUnique({
        where: { id: fiche.jobId },
        select: { outputJsonRaw: true },
      });
      const o = job?.outputJsonRaw;
      if (!o || typeof o !== "object" || Array.isArray(o) || !(CLE_FORCAGE_SOUS_SEUIL in o)) return;
      const { [CLE_FORCAGE_SOUS_SEUIL]: _marque, ...reste } = o as Record<string, unknown>;
      await tx.contentGenJob.update({
        where: { id: fiche.jobId },
        data: { outputJsonRaw: reste as never },
      });
    });
  } catch (e) {
    console.warn(
      `[publish] could not clear forcage mark for review ${reviewQueueId}:`,
      e instanceof Error ? e.message : String(e),
    );
  }
}

/**
 * Wrapper de `runPublishPipeline` : tout échec inattendu marque le job `failed`
 * (cf. markPublishJobFailed) AVANT de re-throw, pour que BullMQ gère le
 * retry/backoff et déclenche le handler `failed` (Sentry + Telegram) comme
 * avant. Le throw `kill_switch_active` est volontaire (pause Will) → requeue
 * sans marquer `failed`.
 */
async function processJob(job: Job<PublishJobPayload>): Promise<void> {
  try {
    await runPublishPipeline(job);
  } catch (err) {
    // Fix 2026-08-15 (D3) — DelayedError = report volontaire (fenêtre drip /
    // cap journalier), PAS un échec : re-throw tel quel pour que BullMQ
    // l'intercepte (worker.js), sans marquer le ContentGenJob `failed`.
    if (err instanceof DelayedError) throw err;
    // Job annulé pendant la transaction de publication : l'article a été défait. Ni `failed`, ni
    // nouvel essai, ni alerte ; la fiche redevient `pending` (visible et relançable).
    if (err instanceof JobAnnuleError) {
      await retirerFicheApprouvee(
        job.data.reviewQueueId,
        "pending",
        "[job annulé] publication défaite",
        ["approved", "promoted_t1"],
      );
      return;
    }
    const errMsg = err instanceof Error ? err.message : String(err);
    if (errMsg !== "kill_switch_active") {
      await markPublishJobFailed(job.data.reviewQueueId, errMsg);
    }
    throw err;
  }
}

let workerInstance: Worker<PublishJobPayload> | null = null;

export function startPublishWorker(): Worker<PublishJobPayload> {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — publish-worker cannot start");
  workerInstance = new Worker<PublishJobPayload>(QUEUE_NAME, processJob, {
    connection: { url: redisUrl },
    concurrency: 3,
    lockDuration: 120_000, // évite stall → double-ping IndexNow si opération réseau lente
    limiter: { max: 20, duration: 60_000 }, // 20/min — Prisma serial safe
    // P2-23 audit indexation 2026-05-18 — bornage retention Redis :
    // garde 1000 jobs completed + 5000 jobs failed max (BullMQ purge auto).
    // Évite saturation Redis long-terme sur high-volume workers.
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 5000 },
  });
  workerInstance.on("failed", (job, err) => {
    // Fix 2026-08-15 (D3) — défense en profondeur : BullMQ v5 n'émet
    // normalement PAS `failed` pour un DelayedError (intercepté dans
    // worker.js), mais si une version/un chemin le laissait passer, un report
    // volontaire de job ne doit déclencher NI Sentry NI Telegram NI marquage
    // failed — même traitement que kill_switch_active.
    if (err instanceof DelayedError || err?.name === "DelayedError") {
      console.log(`[content-publish-worker] job ${job?.id} delayed (drip/cap), pas un échec`);
      return;
    }
    console.error(`[content-publish-worker] job ${job?.id} failed:`, err);
    // Sprint S+4-C (audit content-gen deep 2026-05-18 P1-7) — Sentry capture
    // additif à console.error + Telegram. Stack traces + tags + extras
    // PII-safe (sanitizeJobData) → fingerprint déterministe pour groupage
    // dashboard. NB : skip Sentry sur kill_switch_active (volontaire, pas un
    // bug — équivalent business pause par Will).
    const errMsg = err instanceof Error ? err.message : String(err);
    if (errMsg !== "kill_switch_active") {
      captureWorkerError("publish", QUEUE_NAME, job, err);
    }
    // P1-12 audit indexation 2026-05-15 — alerte Telegram sur publish failed.
    // Publish a le blast radius le plus élevé du pipeline content-gen (Article
    // inséré + IndexNow + ISR revalidate + fact-check enqueue). Avant ce patch,
    // un échec restait silencieux (console.error seul). Pattern aligné sur
    // content-gen-worker / content-orchestrator-worker.
    const reviewId =
      (job?.data as { readonly reviewQueueId?: string } | undefined)?.reviewQueueId ?? "?";
    if (errMsg !== "kill_switch_active") {
      // 2026-07-20 : rétrogradé INCIDENT → MONITORING. Un job de publication qui
      // échoue est opérationnel (pas une panne serveur). Reste visible (risque
      // d'insertion partielle) mais en jaune, pas en « 🔴 Incident » rouge.
      void sendTelegram({
        tag: "MONITORING",
        body:
          `*[⚠️ PUBLICATION ÉCHOUÉE]* Le job de publication \`${job?.id ?? "?"}\` a échoué ` +
          `(reviewQueueId=\`${reviewId}\`).\n` +
          `Erreur : ${errMsg}.\n` +
          `Article peut-être inséré partiellement — vérifier prisma.article + GenerationLog.`,
      }).catch(() => {
        // best-effort
      });
    }
  });
  workerInstance.on("completed", (job) => {
    console.log(`[content-publish-worker] job ${job.id} OK`);
  });
  return workerInstance;
}

export async function stopPublishWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
  // IndexNow queue cleanup déplacé dans le helper enqueue-indexing (Sprint 9).
}
