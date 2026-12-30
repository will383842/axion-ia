/**
 * Content Generator — Quality improver worker (§ 27 v1.7).
 *
 * Picks ContentGenJob avec `status='quality_improving'` (positionné par le
 * worker primaire `content-gen-worker` quand score < seuil). Re-prompte
 * sections ciblées + ré-évalue qualité. Si nouveau score >= target → bascule
 * `needs_review`. Sinon increment `qualityImprovementAttempts`, et au-delà du
 * cap configuré → bascule `failed` avec error doctrine.
 *
 * V1 = skeleton functional. Pipeline complet (re-prompt LLM avec system
 * prompt enrichi sections sous-performantes) arrive V2 quand on a un dataset
 * pour identifier patterns de re-prompt utiles.
 */

import { leverBudget, signalerBudget } from "@/server/content-gen/alertes-budget";
import { estEssaiPlan2027 } from "@/server/content-gen/plan-365/marqueur-essai";
import { QUALITY_LOOP_DEFAUTS } from "@/server/content-gen/quality/reglages-boucle-defauts";
import {
  demandeDejaPosee,
  essaisMaximum,
  relectureHumaineExigee,
  statutSortieGeneration,
} from "@/server/content-gen/quality/demande-humaine";
import {
  appliquerDemandeHumaine,
  lireDemandeHumaine,
  lireStatutFiche,
} from "@/server/content-gen/quality/demande-humaine-io";
import { verifierConditionsAvantPorte } from "@/server/content-gen/plan-365/publication-auto";
import { sansRelectureAutorisee } from "@/server/content-gen/quality/relecture-obligatoire";
import { Queue, Worker, type Job } from "bullmq";
import { campagneArretee } from "@/server/content-gen/campaigns/campagne-arretee";
import { reporterPourCoupeCircuit } from "./lib-pause-coupe-circuit";
import { enqueuePublish } from "@/server/content-gen/publication/enfiler-publication";
import { prisma } from "@/lib/prisma";
import { lireDepensesUsd } from "@/server/seo-pilotage/lecture-unique/depenses";
import { readContentGenConfig } from "@/server/actions/content-gen/_settings";
// Fix 2026-08-15 (audit e2e, C8) — `readKillSwitchFailSafe` : une erreur DB
// transitoire ne doit pas « dé-geler » silencieusement un arrêt d'urgence.
import { persistContentGenConfig, readKillSwitchFailSafe } from "@/server/content-gen/config-store";
// Fix 2026-08-15 (audit e2e, C2) — politique de retries partagée pour les files
// créées à la volée (sans elle : attempts=1, cf. job-options.ts).
import { CONTENT_GEN_JOB_OPTIONS } from "@/server/content-gen/queue/job-options";
import { logGeneration, logStep } from "@/server/content-gen/shared/generation-log";
import { etatExecution } from "@/server/queue/lib/annulation-job";
// B.8 P1.5 P0-3 — LLM-as-judge (reviewer multi-dim, gpt-4o depuis la décision
// Will 2026-07-09 « 100% OpenAI » — cf. llm-judge.ts).
import {
  reviewArticle,
  JUDGE_THRESHOLDS,
  type JudgeResult,
  type JudgeThresholds,
} from "@/server/content-gen/reviewer/llm-judge";
// Fix 2026-07-17 — routage du verdict (module pur, testable sans mock).
import {
  resolveJudgeOutcome,
  type AutoPublishPolicies,
} from "@/server/content-gen/quality/judge-outcome";
import { statutApresJugeJourneeIA } from "@/server/content-gen/quality/relecture-journee-ia";
import type { ContentType, SearchIntent } from "../../../../prisma/generated/client";
// P1-3 — Sentry capture pour observabilité prod (audit S+4-C).
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import { sendTelegram } from "@/lib/telegram";

const QUEUE_NAME = "content-quality-improver";

let contentGenQueue: Queue | null = null;
function getContentGenQueue(): Queue | null {
  if (contentGenQueue) return contentGenQueue;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return null;
  // Fix 2026-08-15 (audit e2e, C2) — sans `defaultJobOptions`, cette file
  // ad-hoc héritait du défaut BullMQ (attempts=1) : la re-génération enfilée
  // vers content-gen qui rencontrait le kill switch (throw volontaire pour
  // re-livraison) mourait définitivement à la 1ʳᵉ tentative — le contenu
  // restait bloqué au lieu d'être repris au dégel.
  contentGenQueue = new Queue("content-gen", {
    connection: { url: redisUrl },
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  return contentGenQueue;
}

let publishQueue: Queue | null = null;
function getPublishQueue(): Queue | null {
  if (publishQueue) return publishQueue;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return null;
  // Fix 2026-08-15 (audit e2e, C2) — même correctif : un incident passager au
  // publish (Redis/DB/kill switch) perdait le job définitivement (attempts=1).
  publishQueue = new Queue("content-publish", {
    connection: { url: redisUrl },
    defaultJobOptions: CONTENT_GEN_JOB_OPTIONS,
  });
  return publishQueue;
}

/** Formate les issues du LLM-judge en feedback lisible pour le re-prompt. */
function formatJudgeFeedback(judge: JudgeResult): string {
  const p0 = judge.issues.filter((i) => i.severity === "P0");
  const p1 = judge.issues.filter((i) => i.severity === "P1");
  const lines: string[] = [`Score global : ${judge.globalScore.toFixed(1)}/10`];
  if (p0.length > 0) {
    lines.push(`Issues P0 critiques :`);
    p0.forEach((i) => lines.push(`  - [${i.section}] ${i.issue} → ${i.suggestedFix}`));
  }
  if (p1.length > 0) {
    lines.push(`Issues P1 à corriger :`);
    p1.forEach((i) => lines.push(`  - [${i.section}] ${i.issue} → ${i.suggestedFix}`));
  }
  const weakDims = Object.entries(judge.dimensions)
    .filter(([, d]) => d.score < 7)
    .map(([k, d]) => `${k} (${d.score}/10 — ${d.comment})`);
  if (weakDims.length > 0) {
    lines.push(`Dimensions faibles : ${weakDims.join(" ; ")}`);
  }
  return lines.join("\n");
}

interface QualityLoopMonthSpent {
  readonly usd: number;
  readonly month: string; // "YYYY-MM"
}

/** Clé ContentGenConfig pour tracker les coûts mensuels du quality_loop. */
const QUALITY_LOOP_SPENT_KEY = "quality_loop_month_spent";

function currentMonthKey(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Audit 2026-05-15 P1-13 : enforcement monthlyBudgetCapUsd quality_loop.
 *
 * Lit les coûts mensuels accumulés du quality_loop dans `ContentGenConfig`.
 * Si reset mensuel détecté, remet à 0. Retourne le total USD du mois courant.
 *
 * Fix 2026-08-15 (audit e2e, C5) — la clé est désormais réellement incrémentée
 * (cf. `addQualityLoopSpend`) : jusqu'ici la V2 (juge LLM + re-génération)
 * dépensait sans jamais alimenter ce compteur, donc le cap 100 $/mois comparé
 * plus bas ne pouvait JAMAIS se déclencher — garde morte.
 */
async function getQualityLoopMonthSpent(): Promise<number> {
  const month = currentMonthKey();
  const stored = await readContentGenConfig<QualityLoopMonthSpent>(QUALITY_LOOP_SPENT_KEY, {
    usd: 0,
    month,
  });
  // Reset mensuel automatique si on change de mois
  if (stored.month !== month) {
    await persistContentGenConfig(
      QUALITY_LOOP_SPENT_KEY,
      { usd: 0, month },
      "system",
      "Reset mensuel automatique quality_loop spent",
    );
    return 0;
  }
  return stored.usd;
}

/**
 * Fix 2026-08-15 (audit e2e, C5) — incrémente la dépense mensuelle de la boucle
 * qualité (clé `quality_loop_month_spent`).
 *
 * Pourquoi : le cap `monthlyBudgetCapUsd` (100 $/mois) lisait cette clé et la
 * remettait à zéro au changement de mois, mais AUCUN code ne l'incrémentait —
 * la boucle pouvait dépenser sans limite, le garde-fou budgétaire était mort.
 * Sont désormais comptés : le coût du juge LLM (mesuré via CostLedger, car
 * le coût est tracké par le provider) et le coût de chaque re-génération
 * (appelé depuis content-gen-worker quand un feedback juge est injecté).
 *
 * Fail-open assumé : un échec de lecture/écriture ne casse jamais le job (le
 * cap est un plafond de confort, pas un invariant de cohérence). Le
 * lire-modifier-écrire n'est pas atomique sous concurrence (2 workers) : une
 * perte occasionnelle de quelques cents est tolérable pour un cap approximatif.
 *
 * Exporté : content-gen-worker l'importe pour comptabiliser les re-générations.
 */
export async function addQualityLoopSpend(deltaUsd: number, jobId?: string): Promise<void> {
  if (!Number.isFinite(deltaUsd) || deltaUsd <= 0) return;
  try {
    const month = currentMonthKey();
    const stored = await readContentGenConfig<QualityLoopMonthSpent>(QUALITY_LOOP_SPENT_KEY, {
      usd: 0,
      month,
    });
    // Changement de mois entre deux passes : on repart de 0 (même sémantique
    // que le reset de getQualityLoopMonthSpent).
    const base = stored.month === month ? stored.usd : 0;
    const usd = Math.round((base + deltaUsd) * 10_000) / 10_000;
    await persistContentGenConfig(
      QUALITY_LOOP_SPENT_KEY,
      { usd, month },
      "quality-loop",
      `Dépense boucle qualité +$${deltaUsd.toFixed(4)}${jobId ? ` (job ${jobId})` : ""}`,
    );
  } catch (err) {
    // Fail-open : le suivi budgétaire ne doit jamais faire échouer un job.
    console.warn(
      "[quality-loop] incrément dépense mensuelle échoué (fail-open):",
      err instanceof Error ? err.message : err,
    );
  }
}

export interface QualityImproveJobPayload {
  readonly contentGenJobId: string;
  readonly previousScore: number;
}

interface QualityLoopSettings {
  readonly enabled: boolean;
  readonly minScoreThreshold: number;
  readonly targetScore: number;
  readonly maxAttemptsAuto: number;
  readonly monthlyBudgetCapUsd: number;
}

/**
 * Garantit qu'un job entrant en relecture humaine a bien sa ligne `ReviewQueue`.
 *
 * ⚠️ Le statut `needs_review` NE SUFFIT PAS. L'écran de relecture de la console
 * se construit à partir de `ReviewQueue` : sans cette ligne, le job existe en
 * base, porte un contenu généré et payé, et n'apparaît NULLE PART. Personne ne
 * peut ni le valider, ni le rejeter, ni même le voir. C'est déjà écrit dans
 * `content-gen-worker.ts` (« Sans cette row, /review-queue/[id] ne trouve
 * rien ») — mais ce worker-ci ne l'appliquait que sur son chemin
 * d'auto-publication.
 *
 * Mesuré en production le 2026-09-01 : **51 jobs `needs_review` sans ligne de
 * relecture**, tous avec `qualityImprovementAttempts ≥ 1`, donc tous sortis
 * d'ici. Le plus récent datait du 24/08 : le trou était encore ouvert.
 *
 * `update: {}` est délibéré : si une ligne existe déjà, on n'y touche pas. Un
 * job qui repasse par la boucle ne doit jamais faire retomber en `pending` une
 * décision humaine déjà prise (`approved` / `rejected`).
 *
 * Exporté pour les tests uniquement.
 */
export async function ensurePendingReviewRow(
  contentGenJobId: string,
  debutPasse?: Date,
): Promise<void> {
  try {
    await prisma.reviewQueue.upsert({
      where: { jobId: contentGenJobId },
      create: { jobId: contentGenJobId, status: "pending" },
      update: {},
    });
    // C2 : « Demander des modifications » met la ligne en `needs_edits`, état que ni
    // approuver ni refuser n'acceptent. Le verdict « publish » ne l'approuve plus
    // automatiquement : on la rend à la relecture (`pending`) pour ne pas la bloquer.
    await prisma.reviewQueue.updateMany({
      where: { jobId: contentGenJobId, status: "needs_edits" },
      data: { status: "pending", reviewedBy: null, reviewedAt: null },
    });
    // Fiche approuvée (ou promue) AVANT cette passe : elle porte l'ANCIEN texte, qu'une publication
    // différée pourrait publier. Une approbation donnée pendant la passe (reviewedAt ≥ début) reste.
    if (debutPasse) {
      await prisma.reviewQueue.updateMany({
        where: {
          jobId: contentGenJobId,
          status: { in: ["approved", "promoted_t1"] },
          reviewedAt: { lt: debutPasse },
        },
        data: { status: "pending", reviewedBy: null, reviewedAt: null },
      });
    }
  } catch (err) {
    // Fail-open : ne jamais faire échouer une passe de boucle qualité pour la
    // file de relecture. Mais on le DIT — un échec silencieux ici est
    // exactement ce qui a produit les 51 orphelins.
    console.warn(
      `[quality-improver] ligne de relecture non créée job=${contentGenJobId}:`,
      err instanceof Error ? err.message : err,
    );
  }
}

/**
 * Chemin Claude (interrupteur allumé + type blog) : un refus de la porte ou une erreur
 * Anthropic devient `UnrecoverableError`. Rend `null` sinon (interrupteur éteint,
 * erreur OpenAI, autre type) : l'erreur d'origine est alors traitée comme avant.
 * Les imports restent différés par prudence de chargement ; `llm-judge` importe
 * déjà `blog-claude` statiquement, donc ce module est de toute façon chargé.
 * Exporté pour les tests.
 */
export async function erreurJugeNonRelancableCheminClaude(
  err: unknown,
  contentType: string,
): Promise<Error | null> {
  if (process.env["CONTENT_GEN_BLOG_CLAUDE"] !== "true") return null;
  const { BlogClaudeRefusError } = await import("@/server/content-gen/providers/blog-claude");
  const { typeClaudeAutorise } = await import("@/server/content-gen/providers/types-claude");
  const { ProviderError } = await import("@/server/content-gen/providers/IProvider");
  const { UnrecoverableError } = await import("bullmq");
  if (
    typeClaudeAutorise(contentType) &&
    (err instanceof BlogClaudeRefusError ||
      (err instanceof ProviderError && err.provider === "anthropic"))
  ) {
    return err instanceof UnrecoverableError ? err : new UnrecoverableError((err as Error).message);
  }
  return null;
}

/** Conflit d'unicité Prisma (P2002). */
const estConflitUnique = (err: unknown): boolean =>
  typeof err === "object" && err !== null && (err as { code?: unknown }).code === "P2002";

async function processJob(job: Job<QualityImproveJobPayload>): Promise<void> {
  const { contentGenJobId, previousScore } = job.data;

  // Kill switch hard-gate (P1-7 fix audit opérationnel 2026-05-14).
  // Fix 2026-08-15 (C8) — lecture fail-SAFE : état illisible (panne DB) =
  // switch considéré ACTIF, on ne continue pas à dépenser en aveugle.
  const killSwitch = await readKillSwitchFailSafe();
  if (killSwitch.active) {
    console.log(`[quality-improver-worker] kill switch active, report job ${contentGenJobId}`);
    // Constat 4 : report 15 min sans compter d'essai.
    return reporterPourCoupeCircuit(job);
  }

  // Lu AVANT toute écriture : un job annulé (ou déjà sorti de la boucle) n'est ni jugé ni réécrit.
  const dbJob = await prisma.contentGenJob.findUnique({ where: { id: contentGenJobId } });
  if (!dbJob) throw new Error(`ContentGenJob ${contentGenJobId} not found`);
  if (dbJob.status !== "quality_improving") {
    await logStep(
      contentGenJobId,
      "quality_loop_pass",
      `Boucle qualité ignorée : le job est « ${dbJob.status} », plus « quality_improving »`,
      { issue: "job_hors_boucle", statut: dbJob.status },
    ).catch(() => undefined);
    return;
  }
  // Début de cette passe : une fiche approuvée (ou promue) avant lui est rendue à la relecture en
  // sortie `needs_review` (cf. `ensurePendingReviewRow`).
  const debutPasse = new Date();
  // Écriture conditionnelle de la boucle : même statut, même jeton (`startedAt`), même nombre de
  // passes qu'à la lecture. Un job annulé, relancé ou déjà traité ailleurs n'est jamais écrasé.
  // `count === 0` → rien n'a été écrit et l'appelant s'arrête.
  const ecrireBoucle = async (
    data: Record<string, unknown>,
    attendu: { status?: string; tentatives?: number } = {},
    client: Pick<typeof prisma, "contentGenJob"> = prisma,
  ): Promise<boolean> => {
    const r = await client.contentGenJob.updateMany({
      where: {
        id: contentGenJobId,
        status: (attendu.status ?? "quality_improving") as never,
        startedAt: dbJob.startedAt,
        qualityImprovementAttempts: attendu.tentatives ?? dbJob.qualityImprovementAttempts,
      },
      // Un rejet ferme est un échec : daté, comme les autres, pour la cloche.
      data: {
        ...data,
        ...(data["status"] === "quarantined_critical" ? { completedAt: new Date() } : {}),
      } as never,
    });
    return r.count > 0;
  };

  // Même écriture, avec la fiche de relecture dans la même transaction : quand l'ancien `updatedAt`
  // est gardé, un job de plus de 30 jours sans fiche ne serait plus rattrapé par le balayage.
  const ecrireAvecFiche = (data: Record<string, unknown>): Promise<boolean> =>
    prisma.$transaction(async (tx) => {
      if (!(await ecrireBoucle(data, {}, tx))) return false;
      await tx.reviewQueue.createMany({
        data: [{ jobId: contentGenJobId, status: "pending" }],
        skipDuplicates: true,
      });
      return true;
    });

  // Rejeu d'une demande humaine DÉJÀ prise en charge (marqueur présent) : traité APRÈS la garde
  // d'annulation et AVANT les contrôles de réglage, de budget et de plafond, qui ne doivent pas le
  // faire basculer en needs_review. Rien n'est recompté ; la même clé de file est renvoyée.
  const demande =
    dbJob.status === "quality_improving" ? await lireDemandeHumaine(contentGenJobId) : null;
  if (
    demande &&
    demandeDejaPosee(dbJob.outputJsonRaw, demande.reviewedAt) &&
    (await appliquerDemandeHumaine(dbJob, getContentGenQueue()))
  ) {
    return;
  }

  const settings = await readContentGenConfig<QualityLoopSettings>(
    "quality_loop",
    QUALITY_LOOP_DEFAUTS,
  );

  if (!settings.enabled) {
    if (!(await ecrireBoucle({ status: "needs_review" }))) return;
    await ensurePendingReviewRow(contentGenJobId, debutPasse);
    return;
  }

  // Audit 2026-05-15 P1-13 : enforcement monthlyBudgetCapUsd.
  // Si le cap mensuel est atteint, bascule needs_review au lieu de re-tenter.
  const monthSpentUsd = await getQualityLoopMonthSpent();
  if (monthSpentUsd >= settings.monthlyBudgetCapUsd) {
    // C33 — dit tout de suite qu'un budget bloque (une alerte par jour) ; ne change pas la décision.
    await signalerBudget({
      budget: "boucle_qualite_mois",
      niveau: "bloque",
      depenseUsd: monthSpentUsd,
      plafondUsd: settings.monthlyBudgetCapUsd,
    }).catch(() => undefined);
    if (!(await ecrireBoucle({ status: "needs_review" }))) return;
    await ensurePendingReviewRow(contentGenJobId, debutPasse);
    await logGeneration({
      jobId: contentGenJobId,
      level: "warn",
      step: "quality_loop_budget_cap_reached",
      message: `Quality loop budget cap atteint (${monthSpentUsd.toFixed(2)}/${settings.monthlyBudgetCapUsd} USD ce mois). Manual review requise.`,
    });
    return;
  }

  // C33 — sous le plafond : la bannière « bloqué » du mois s'efface (sans écriture si absente).
  await leverBudget("boucle_qualite_mois").catch(() => undefined);
  if (monthSpentUsd >= settings.monthlyBudgetCapUsd * 0.8) {
    // C33 — avertissement à 80 % du plafond mensuel de la boucle (une fois par jour).
    await signalerBudget({
      budget: "boucle_qualite_mois",
      niveau: "avertissement",
      depenseUsd: monthSpentUsd,
      plafondUsd: settings.monthlyBudgetCapUsd,
    }).catch(() => undefined);
  }

  // D2 (décision Will 2026-05-21) : 3 itérations pour guide_pilier + landing_ville,
  // 2 pour les autres types (cohérence coût/qualité).
  const effectiveMaxAttempts = essaisMaximum(dbJob.contentType, settings.maxAttemptsAuto);

  // Une demande humaine (needs_edits avec consigne) a droit à UNE réécriture de plus ; la boucle
  // automatique reste arrêtée à `effectiveMaxAttempts`.
  const plafond = effectiveMaxAttempts + (demande ? 1 : 0);
  if (dbJob.qualityImprovementAttempts >= plafond) {
    // Cap atteint → bascule needs_review pour décision manuelle Will
    if (!(await ecrireBoucle({ status: "needs_review" }))) return;
    await ensurePendingReviewRow(contentGenJobId, debutPasse);
    await logGeneration({
      jobId: contentGenJobId,
      level: "warn",
      step: "quality_loop_cap_reached",
      message: `Cap ${plafond} atteint (score ${previousScore}, type ${dbJob.contentType}). Manual review.`,
    });
    return;
  }

  // Demande de modifications d'un relecteur : consigne injectée, pas de juge (cf. demande-humaine-io).
  if (await appliquerDemandeHumaine(dbJob, getContentGenQueue())) return;

  // B.8 P0-3 P1.5 — LLM-as-judge review (V2).
  // Lit l'output du job, appelle reviewArticle() (gpt-4o), persiste le
  // editorialScore + verdict. Selon verdict :
  //  - publish : status=needs_review (review queue humain final)
  //  - improve : increment attempts, re-queue jusqu'a maxAttemptsAuto
  //  - reject : status=needs_review (escalate Will) + log P0 issues
  // Étape 5 (réglages DB) — seuils du juge LLM pilotables sans redéploiement
  // (clé ContentGenConfig `judge_thresholds`). Défaut = valeurs éditoriales Will
  // (8.5 / 6.0). Fallback sûr sur le défaut si DB indispo ou valeur absente.
  const jt = await readContentGenConfig<{ publishMin?: number; improveMin?: number }>(
    "judge_thresholds",
    {},
  );
  const clampJudge = (n: number) => Math.max(0, Math.min(10, n));
  const judgeThresholds: JudgeThresholds = {
    PUBLISH_MIN:
      typeof jt.publishMin === "number" ? clampJudge(jt.publishMin) : JUDGE_THRESHOLDS.PUBLISH_MIN,
    IMPROVE_MIN:
      typeof jt.improveMin === "number" ? clampJudge(jt.improveMin) : JUDGE_THRESHOLDS.IMPROVE_MIN,
  };

  // Campagne en pause, annulée ou archivée : le juge (payant) n'est pas appelé. L'article, déjà
  // écrit, part en relecture humaine au lieu de rester bloqué dans la boucle.
  if (dbJob.campaignId) {
    const campagne = await prisma.coverageCampaign.findUnique({
      where: { id: dbJob.campaignId },
      select: { status: true, archivedAt: true },
    });
    if (campagne && campagneArretee(campagne)) {
      // `updatedAt` gardé : rien n'a tourné, le plafond du jour ne doit pas compter cet article.
      if (!(await ecrireAvecFiche({ status: "needs_review", updatedAt: dbJob.updatedAt }))) return;
      await ensurePendingReviewRow(contentGenJobId, debutPasse);
      await logStep(
        contentGenJobId,
        "quality_loop_pass",
        "Campagne arrêtée : juge non appelé, article rendu à la relecture",
        { issue: "campagne_arretee" },
      ).catch(() => undefined);
      return;
    }
  }

  const output = dbJob.outputJsonRaw as Record<string, unknown> | null;
  let judge: JudgeResult | null = null;
  // Fix 2026-08-15 (C5) — borne temporelle pour retrouver le coût du juge dans
  // CostLedger : le coût du juge est tracké par le provider (`JudgeResult.coutUsd`
  // le porte aussi, mais ne s'ajoute pas au ledger), on somme donc les lignes du ledger de CE job écrites après cet
  // instant. Précis au job près (jobId + timestamp), sans toucher au juge.
  const judgePassStartedAt = new Date();
  // Annulé pendant les lectures de réglages : le juge (payant) n'est pas appelé.
  if ((await etatExecution(contentGenJobId, dbJob.startedAt)) !== "a_nous") return;
  if (output && typeof output["title"] === "string" && typeof output["bodyHtml"] === "string") {
    try {
      judge = await reviewArticle(
        {
          title: output["title"] as string,
          ...(typeof output["metaTitle"] === "string"
            ? { metaTitle: output["metaTitle"] as string }
            : {}),
          ...(typeof output["metaDescription"] === "string"
            ? { metaDescription: output["metaDescription"] as string }
            : {}),
          bodyHtml: output["bodyHtml"] as string,
          ...(typeof output["bodyText"] === "string"
            ? { bodyText: output["bodyText"] as string }
            : {}),
          ...(Array.isArray(output["faq"])
            ? {
                faq: (output["faq"] as ReadonlyArray<Record<string, unknown>>)
                  .filter(
                    (q): q is { question: string; answer: string } =>
                      typeof q["question"] === "string" && typeof q["answer"] === "string",
                  )
                  .map((q) => ({ question: q.question, answer: q.answer })),
              }
            : {}),
          ...((): { primaryKeyword?: string } => {
            const ip = dbJob.inputPayload as Record<string, unknown> | null;
            const pk = ip && typeof ip["primaryKeyword"] === "string" ? ip["primaryKeyword"] : null;
            return pk ? { primaryKeyword: pk } : {};
          })(),
          jobId: contentGenJobId,
        },
        judgeThresholds,
        // Ne sert qu'au calcul « relecture par Claude » (jamais envoyé à OpenAI).
        { typeBlog: dbJob.contentType },
      );
    } catch (err) {
      // Chemin Claude (interrupteur allumé + type blog) : un refus de la porte ou
      // une erreur Anthropic ne doit ni être avalée (le juge « absent » relancerait
      // une régénération) ni être rejouée par BullMQ : échec définitif.
      const convertie = await erreurJugeNonRelancableCheminClaude(err, dbJob.contentType);
      if (convertie) throw convertie;
      await logGeneration({
        jobId: contentGenJobId,
        level: "error",
        step: "quality_loop_pass",
        message: `LLM-judge failed: ${err instanceof Error ? err.message : "unknown"}`,
      });
    }
    // Fix 2026-08-15 (audit e2e, C5) — comptabilise le coût RÉEL de l'appel juge
    // dans la dépense mensuelle de la boucle (le cap 100 $/mois était comparé à
    // une clé jamais incrémentée). Lu dans CostLedger (le provider y trace chaque
    // appel avec jobId) ; fail-open : un ledger indisponible ne casse pas le job.
    try {
      const judgeSpend = await lireDepensesUsd(prisma, {
        jobId: contentGenJobId,
        depuis: judgePassStartedAt,
      });
      await addQualityLoopSpend(judgeSpend, contentGenJobId);
    } catch (err) {
      console.warn(
        "[quality-loop] lecture coût juge (CostLedger) échouée (fail-open):",
        err instanceof Error ? err.message : err,
      );
    }
  }

  const editorialScoreInt = judge ? Math.round(judge.globalScore * 10) : null; // /100
  const verdict = judge?.verdict ?? "improve";
  const reachedCap = dbJob.qualityImprovementAttempts + 1 >= effectiveMaxAttempts;

  // P0-7 fix 2026-05-21 — Distinguer REJECT (P0 violation) de cap-reached.
  // Un verdict "reject" du LLM-judge = issues P0 critiques détectées (SIREN hardcodé,
  // violation AI Act, contenu dangereux). Nécessite escalade immédiate vs simple cap.
  const isHardReject = verdict === "reject";

  const policies = await readContentGenConfig<AutoPublishPolicies>("policies", {});
  const isRss = dbJob.contentType === "blog_from_rss";

  // V2 re-prompt loop : si verdict=improve ET cap non atteint → persiste le
  // feedback judge dans outputJsonRaw + re-enqueue content-gen pour re-générer
  // avec le feedback ciblé.
  // P0-7 — REJECT P0 → quarantined_critical (violations AI Act, SIREN hardcodé…).
  // Fix 2026-07-17 — verdict `publish` → `approved` (cf. resolveJudgeOutcome).
  // Cap atteint sans P0 → needs_review (revue éditoriale standard).
  const issueJuge = resolveJudgeOutcome({
    verdict,
    judgeRan: judge !== null,
    reachedCap,
    doctrineCheckPassed: dbJob.doctrineCheckPassed,
    isRss,
    policies,
    // Relecture obligatoire dans la console : aucun titre du plan n'est approuvé sans une personne.
    plan365AutoPublication:
      sansRelectureAutorisee(policies) &&
      verifierConditionsAvantPorte({
        inputPayload: dbJob.inputPayload,
        contentType: dbJob.contentType,
        output: dbJob.outputJsonRaw,
        env: process.env,
      }).autorise,
  });
  // Offre « Journée IA » : jamais d'auto-publication sur verdict du juge, quelle que soit la
  // note. Le contenu reste en relecture humaine (et ne squatte pas la clé `publish-<id>`).
  let nomCampagne: string | null = null;
  if (issueJuge === "approved" && dbJob.campaignId) {
    nomCampagne =
      (
        await prisma.coverageCampaign
          .findUnique({ where: { id: dbJob.campaignId }, select: { name: true } })
          .catch(() => null)
      )?.name ?? null;
  }
  let nextStatus = statutApresJugeJourneeIA(issueJuge, {
    output: dbJob.outputJsonRaw,
    inputPayload: dbJob.inputPayload,
    campaignName: nomCampagne,
  });
  // Garde humaine : ni régénération ni publication automatique tant qu'une fiche en attente, à
  // corriger ou refusée existe, ou que le job porte la marque « annulé par un humain, relancé ».
  // Lue au dernier moment ; une fiche créée ensuite est rattrapée à l'écriture de la fiche.
  if (nextStatus === "approved" || nextStatus === "quality_improving") {
    const ficheStatut = await lireStatutFiche(contentGenJobId);
    if (
      statutSortieGeneration(nextStatus, ficheStatut) === "needs_review" ||
      relectureHumaineExigee(dbJob.inputPayload)
    ) {
      nextStatus = "needs_review";
    }
  }
  // Article test du plan 2027 (C24) : jamais approuvé par le juge, il attend un humain.
  if (estEssaiPlan2027(dbJob.inputPayload)) nextStatus = "needs_review";
  const shouldRegenerate = nextStatus === "quality_improving";
  const shouldAutoPublish = nextStatus === "approved";

  // Persiste le feedback judge dans outputJsonRaw.judgeIssues pour que le
  // content-gen-worker puisse l'injecter dans le prompt de re-génération.
  const judgeFeedback = judge ? formatJudgeFeedback(judge) : null;
  const existingOutput = (dbJob.outputJsonRaw as Record<string, unknown> | null) ?? {};
  const updatedOutput = judgeFeedback
    ? { ...existingOutput, judgeIssues: judgeFeedback }
    : existingOutput;

  // Annulé (ou relancé) pendant le juge : ni statut, ni mise en file, ni fiche, ni publication.
  const tentativesApres = dbJob.qualityImprovementAttempts + 1;
  const ecrit = await ecrireBoucle({
    status: nextStatus,
    qualityImprovementAttempts: { increment: 1 },
    ...(editorialScoreInt !== null ? { editorialScore: editorialScoreInt } : {}),
    ...(judgeFeedback ? { outputJsonRaw: updatedOutput as never } : {}),
  });
  if (!ecrit) {
    await logStep(
      contentGenJobId,
      "quality_loop_pass",
      "Verdict du juge non appliqué : le job a été annulé ou relancé pendant le juge",
      { issue: "job_annule_pendant_juge" },
    ).catch(() => undefined);
    return;
  }
  // Chemin le plus fréquent de sortie de boucle (cap atteint, rejet ferme sans
  // P0) : c'est lui qui produisait le gros des orphelins.
  // Un rejet ferme (quarantaine) qui porte un texte a aussi sa fiche : sans elle, aucun écran ne
  // le montrait. Aucune voie automatique ne publie ni ne relance une fiche en quarantaine.
  const corps = (existingOutput as { bodyHtml?: unknown }).bodyHtml;
  const quarantaineAvecTexte =
    nextStatus === "quarantined_critical" && typeof corps === "string" && corps.trim() !== "";
  if (nextStatus === "needs_review" || quarantaineAvecTexte) {
    await ensurePendingReviewRow(contentGenJobId, debutPasse);
  }

  // P0-7 — Log + Telegram escalade REJECT distinct du cap-reached.
  if (isHardReject && judge) {
    const p0Issues = judge.issues.filter((i) => i.severity === "P0");
    await logGeneration({
      jobId: contentGenJobId,
      level: "error",
      step: "quality_loop_hard_reject",
      message: `Juge qualité — rejet ferme : ${p0Issues.length} problème${p0Issues.length > 1 ? "s" : ""} critique${p0Issues.length > 1 ? "s" : ""} (P0). Reprise manuelle requise. Note : ${judge.globalScore.toFixed(1)}/10`,
    });
    // 2026-07-20 : rétrogradé INCIDENT → MONITORING. Le rejet qualité d'UN
    // article est opérationnel (filtrage normal du content-gen), pas une panne
    // serveur → « 🔴 Incident » réservé aux vraies pannes.
    void sendTelegram({
      tag: "MONITORING",
      body:
        `*[⚠️ ARTICLE REJETÉ (qualité)]* L'IA-juge a rejeté le contenu \`${contentGenJobId}\`.\n` +
        `Score : ${judge.globalScore.toFixed(1)}/10 — ${p0Issues.length} problème(s) bloquant(s).\n` +
        p0Issues.map((i) => `• [${i.section}] ${i.issue}`).join("\n"),
    }).catch(() => {});
  }

  await logStep(
    contentGenJobId,
    "quality_loop_pass",
    `Judge verdict=${verdict}${isHardReject ? " [HARD REJECT — P0 issues]" : ""} globalScore=${judge?.globalScore ?? "n/a"} attempt=${dbJob.qualityImprovementAttempts + 1}/${settings.maxAttemptsAuto} → ${nextStatus}${shouldRegenerate ? " (re-enqueue content-gen)" : ""}`,
    judge
      ? {
          verdict: judge.verdict,
          is_hard_reject: isHardReject,
          global_score: judge.globalScore,
          dimensions: judge.dimensions,
          issues_count: judge.issues.length,
          p0_issues: judge.issues.filter((i) => i.severity === "P0").length,
          previous_score: previousScore,
          should_regenerate: shouldRegenerate,
          reached_cap: reachedCap,
        }
      : { previous_score: previousScore, judge_skipped: true },
  );

  if (shouldRegenerate) {
    // Re-enqueue content-gen avec le même payload + feedback judge intégré.
    // Le content-gen-worker lira outputJsonRaw.judgeIssues et l'injectera
    // comme improvementFeedback dans le generator.
    const queue = getContentGenQueue();
    if (queue) {
      const ip = dbJob.inputPayload as Record<string, unknown> | null;
      const attempt = dbJob.qualityImprovementAttempts + 1;
      await queue.add(
        "generate",
        {
          contentGenJobId,
          contentType: dbJob.contentType as ContentType,
          targetSearchIntent: dbJob.targetSearchIntent as SearchIntent,
          inputPayload: ip ?? {},
        },
        { jobId: `content-gen-improve-${attempt}-${contentGenJobId}` },
      );
    } else {
      // Redis absent — fail-soft : needs_review sans re-génération.
      if (
        !(await ecrireBoucle(
          { status: "needs_review" },
          { status: nextStatus, tentatives: tentativesApres },
        ))
      ) {
        return;
      }
      await ensurePendingReviewRow(contentGenJobId, debutPasse);
    }
  }

  if (shouldAutoPublish) {
    // Fix 2026-07-17 — le verdict `publish` déclenche la publication, au lieu de
    // dormir en `needs_review`. Chemin identique à celui du content-gen-worker
    // (§ « if (nextStatus === "approved") ») : ligne ReviewQueue approuvée puis
    // enqueue content-publish. Le job sort de la boucle SANS être passé par le
    // `nextStatus === "approved"` du gen-worker (celui-ci `return` avant la
    // création de la ReviewQueue quand il route vers `quality_improving`), donc
    // c'est bien ici qu'il faut la créer (création seulement ; une fiche existante n'est jamais
    // réapprouvée ici, cf. plus bas).
    const publishQ = getPublishQueue();
    if (publishQ) {
      const score = dbJob.qualityScore ?? 0;
      const autoPromoteTier1MinScore = policies.factoryAutoPromoteTier1MinScore ?? 50;
      const finalTier = (dbJob.outputJsonRaw as Record<string, unknown> | null)?.[
        "finalIndexationTier"
      ];
      // Même formule que le gen-worker : le score DÉTERMINISTE (pas l'editorialScore
      // du juge) décide, et un contenu déclassé tier_3 par un garde-fou (soft-404…)
      // n'est jamais promu.
      //
      // ⚠️ Fix 2026-08-15 — ce drapeau ne décide PLUS du tier. Depuis la décision
      // Will du 2026-06-17, le publish force `tier_1_indexable` pour toute
      // publication ; à false, l'article est publié et indexable, seul le PING
      // moteurs est omis. Le commentaire précédent (« publie en
      // tier_2_noindex_follow — publié, hors index ») était faux depuis deux mois.
      const shouldPromoteTier1 =
        score >= autoPromoteTier1MinScore && finalTier !== "tier_3_noindex_nofollow";

      // Garde sur le statut du JOB. Annulé depuis l'écriture : rien n'est approuvé ni publié.
      const encore = await prisma.contentGenJob.findUnique({
        where: { id: contentGenJobId },
        select: { status: true },
      });
      if (encore?.status === "cancelled") return;

      // Jamais d'approbation d'une fiche qui n'est pas déjà `approved` : une fiche en attente,
      // refusée ou à corriger est une décision (ou une attente) HUMAINE. `updateMany` garde le
      // relecteur d'une fiche déjà approuvée (rien d'autre n'est écrit) ; sans fiche, création.
      const notesAuto = `[auto-pub juge] verdict=publish — éditorial ${judge?.globalScore.toFixed(1) ?? "?"}/10, qualité ${score}/100`;
      let reviewId: string | null = null;
      const dejaApprouvee = await prisma.reviewQueue.updateMany({
        where: { jobId: contentGenJobId, status: "approved" },
        data: { status: "approved" },
      });
      if (dejaApprouvee.count > 0) {
        reviewId =
          (
            await prisma.reviewQueue.findUnique({
              where: { jobId: contentGenJobId },
              select: { id: true },
            })
          )?.id ?? null;
      } else {
        try {
          reviewId = (
            await prisma.reviewQueue.create({
              data: {
                jobId: contentGenJobId,
                status: "approved",
                reviewedAt: new Date(),
                reviewNotes: notesAuto,
              },
              select: { id: true },
            })
          ).id;
        } catch (err) {
          if (!estConflitUnique(err)) throw err;
          const relue = await prisma.reviewQueue.findUnique({
            where: { jobId: contentGenJobId },
            select: { id: true, status: true },
          });
          // `promoted_t1` : reviewId reste nul, sortie `needs_review` ci-dessous (fiche remise en attente).
          if (relue?.status === "approved") reviewId = relue.id;
        }
      }
      if (!reviewId) {
        // Fiche apparue en attente, refusée ou à corriger entre la lecture et l'écriture, ou déjà
        // promue (sortie `needs_review` comme les autres : la fiche promue repasse en attente).
        if (
          !(await ecrireBoucle(
            { status: "needs_review" },
            { status: nextStatus, tentatives: tentativesApres },
          ))
        ) {
          return;
        }
        await ensurePendingReviewRow(contentGenJobId, debutPasse);
        await prisma.reviewQueue
          .updateMany({
            where: { jobId: contentGenJobId, status: "promoted_t1" },
            data: { status: "pending", reviewedBy: null, reviewedAt: null },
          })
          .catch(() => undefined);
        await logGeneration({
          jobId: contentGenJobId,
          level: "warn",
          step: "quality_loop_pass",
          message:
            "Verdict publish non appliqué : une fiche de relecture non approuvée existe. Relecture humaine, rien n'a été publié.",
        });
        return;
      }
      const review = { id: reviewId };

      // Constat 8 : garde anti-zombie (un job `publish-<id>` terminé squatte la clé).
      await enqueuePublish(review.id, shouldPromoteTier1);
      await logStep(
        contentGenJobId,
        "publish",
        `Auto-publication sur verdict juge=publish → tier_1_indexable ${shouldPromoteTier1 ? "+ ping moteurs" : "SANS ping moteurs"}`,
        {
          editorial_score: editorialScoreInt,
          quality_score: score,
          promote_tier1: shouldPromoteTier1,
          auto_promote_min_score: autoPromoteTier1MinScore,
        },
      );
    } else {
      // Redis absent — fail-soft : needs_review, Will publiera manuellement.
      if (
        !(await ecrireBoucle(
          { status: "needs_review" },
          { status: nextStatus, tentatives: tentativesApres },
        ))
      ) {
        return;
      }
      await ensurePendingReviewRow(contentGenJobId, debutPasse);
      await logGeneration({
        jobId: contentGenJobId,
        level: "warn",
        step: "quality_loop_pass",
        message: "Verdict publish mais Redis absent — bascule needs_review (publication manuelle).",
      });
    }
  }
}

let workerInstance: Worker<QualityImproveJobPayload> | null = null;

export function startQualityImproverWorker(): Worker<QualityImproveJobPayload> {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    throw new Error("REDIS_URL not set — content-quality-improver-worker cannot start");
  }
  workerInstance = new Worker<QualityImproveJobPayload>(QUEUE_NAME, processJob, {
    connection: { url: redisUrl },
    concurrency: 2,
    limiter: { max: 5, duration: 60_000 },
    // P0-2 — lockDuration 2min : reviewArticle() (Claude Sonnet) peut dépasser 30s.
    // Sans lockDuration, BullMQ marque le job stalled → double review possible.
    lockDuration: 120_000,
    // P2-23 — bornage retention Redis.
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 5000 },
  });
  workerInstance.on("failed", (job, err) => {
    console.error(`[content-quality-improver-worker] job ${job?.id} failed:`, err);
    captureWorkerError("quality-improver", QUEUE_NAME, job, err);
  });
  return workerInstance;
}

export async function stopQualityImproverWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
}
