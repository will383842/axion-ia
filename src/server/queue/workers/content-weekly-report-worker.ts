/**
 * Content Weekly Report Worker — Sprint A 2026-05-21 (D-P5-3).
 *
 * Cron lundi 7h00 UTC (≈ 8h CET été / 8h CET hiver).
 * Agrège les KPIs de la semaine écoulée et envoie un email récapitulatif
 * à WEEKLY_REPORT_EMAIL (défaut contact@axion-ia.com).
 *
 * KPIs inclus :
 * - Articles publiés / jobs rejetés / quarantainés
 * - Score qualité moyen (LLM-judge)
 * - Coût LLM semaine ($)
 * - Villes actives avec nouveaux jobs
 * - Anomalies détectées (checkAnomalies)
 */

import { whereHorsPorteurs } from "@/server/content-gen/providers/job-porteur";
import { UnrecoverableError, Worker, type Job } from "bullmq";
import { prisma } from "@/lib/prisma";
import { destinataireRapportHebdo } from "@/lib/destinataires-internes";
import { sendEmail } from "@/lib/email/client";
import { cloturerJournal } from "@/server/email/email-log";
import { EmailLogStatus } from "../../../../prisma/generated/client";
import { collecterSectionPilotage } from "@/server/seo-pilotage/rapport-donnees";
import {
  ajouterSectionAuCourriel,
  construireSectionPilotage,
  type SectionRapport,
} from "@/server/seo-pilotage/rapport";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import { classerEchecEnvoi } from "./email-worker";

const QUEUE_NAME = "content-weekly-report";
// SSOT `lib/destinataires-internes.ts`. Ce fichier portait DÉJÀ la bonne
// adresse — c'est justement ce qui rendait la divergence invisible : deux
// autres endroits repliaient sur une boîte Gmail personnelle, et rien ne les
// confrontait. Les trois passent maintenant par la même fonction.
const REPORT_TO = destinataireRapportHebdo();

/** Nom et code d'une erreur : jamais son message (un refus du relais y cite l'adresse). */
function resumeErreur(err: unknown): { nom: string; code: string | number | undefined } {
  const code = (err as { code?: unknown } | null)?.code;
  return {
    nom: err instanceof Error ? err.name : "Error",
    code: typeof code === "string" || typeof code === "number" ? code : undefined,
  };
}

/**
 * L'erreur relancée vers BullMQ, la console et Sentry : nom et code d'origine, rien d'autre.
 * Définitive : BullMQ reconnaît la classe `UnrecoverableError`, quel que soit le nom posé.
 */
function erreurRelancee(err: unknown, definitive: boolean): Error {
  const { nom, code } = resumeErreur(err);
  const message = `envoi du rapport en échec : ${nom}${code === undefined ? "" : ` (${code})`}`;
  const relancee = definitive ? new UnrecoverableError(message) : new Error(message);
  relancee.name = nom;
  return Object.assign(relancee, code === undefined ? {} : { code });
}

async function collectWeeklyStats(since: Date): Promise<{
  published: number;
  rejected: number;
  quarantined: number;
  totalJobs: number;
  avgQualityScore: number | null;
  totalCostUsd: number;
  topVilles: Array<{ ville: string; count: number }>;
  anomalies: string[];
}> {
  const [published, rejected, quarantined, totalJobs, qualityAgg, costAgg, villeRows] =
    await Promise.all([
      prisma.article
        .count({ where: { status: "published", publishedAt: { gte: since } } })
        .catch(() => 0),

      prisma.contentGenJob
        .count({ where: { status: "failed", createdAt: { gte: since } } })
        .catch(() => 0),

      prisma.contentGenJob
        .count({
          where: {
            status: { in: ["quarantined_critical", "quarantined_factcheck"] },
            createdAt: { gte: since },
          },
        })
        .catch(() => 0),

      prisma.contentGenJob
        .count({ where: { createdAt: { gte: since }, ...whereHorsPorteurs } })
        .catch(() => 0),

      prisma.contentGenJob
        .aggregate({
          _avg: { qualityScore: true },
          where: { qualityScore: { not: null }, completedAt: { gte: since } },
        })
        .catch(() => ({ _avg: { qualityScore: null } })),

      prisma.generationProvenance
        .aggregate({
          _sum: { cost: true },
          where: { timestamp: { gte: since } },
        })
        .catch(() => ({ _sum: { cost: null } })),

      // Top 5 villes via ContentGenJob (le champ anchorVilleSlug y est présent)
      prisma.contentGenJob
        .groupBy({
          by: ["anchorVilleSlug"],
          _count: { id: true },
          where: { createdAt: { gte: since }, anchorVilleSlug: { not: null } },
          orderBy: { _count: { id: "desc" } },
          take: 5,
        })
        .catch(() => [] as Array<{ anchorVilleSlug: string | null; _count: { id: number } }>),
    ]);

  const anomalies: string[] = [];
  for (const key of ["alert_quality_drop", "alert_reject_spike", "alert_pipeline_stall"]) {
    try {
      const cfg = await prisma.contentGenConfig.findUnique({ where: { key } });
      if (cfg?.value && typeof cfg.value === "object") {
        const v = cfg.value as { message?: string };
        if (v.message) anomalies.push(`${key}: ${v.message}`);
      }
    } catch {
      // fail-soft
    }
  }

  return {
    published,
    rejected,
    quarantined,
    totalJobs,
    avgQualityScore:
      qualityAgg._avg.qualityScore != null ? Number(qualityAgg._avg.qualityScore) : null,
    totalCostUsd: costAgg._sum.cost != null ? parseFloat(String(costAgg._sum.cost)) : 0,
    topVilles: villeRows.map((v) => ({
      ville: v.anchorVilleSlug ?? "unknown",
      count: v._count.id,
    })),
    anomalies,
  };
}

function buildEmailHtml(
  stats: ReturnType<typeof collectWeeklyStats> extends Promise<infer T> ? T : never,
  weekLabel: string,
): { subject: string; html: string; text: string } {
  const rejectRate = stats.totalJobs > 0 ? Math.round((stats.rejected / stats.totalJobs) * 100) : 0;
  const qualityStr =
    stats.avgQualityScore !== null ? `${stats.avgQualityScore.toFixed(1)}/100` : "N/A";
  const costStr = `$${stats.totalCostUsd.toFixed(2)}`;
  const anomalyHtml =
    stats.anomalies.length > 0
      ? `<tr><td style="color:#c24a1b;font-weight:bold">⚠️ Anomalies</td><td>${stats.anomalies.join("<br>")}</td></tr>`
      : `<tr><td>✅ Anomalies</td><td>Aucune</td></tr>`;
  const villesHtml =
    stats.topVilles.length > 0
      ? stats.topVilles.map((v) => `${v.ville} (${v.count})`).join(", ")
      : "—";

  const subject = `📊 Rapport AxionIA content-gen — ${weekLabel}`;
  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"></head>
<body style="font-family:sans-serif;color:#333;max-width:600px;margin:0 auto;padding:20px">
  <h2 style="color:#c24a1b">📊 Rapport hebdomadaire Content-Gen</h2>
  <p style="color:#666">${weekLabel}</p>
  <table style="width:100%;border-collapse:collapse;margin-top:20px">
    <tr style="background:#faf8f3">
      <th style="text-align:left;padding:8px;border-bottom:2px solid #c24a1b">KPI</th>
      <th style="text-align:left;padding:8px;border-bottom:2px solid #c24a1b">Valeur</th>
    </tr>
    <tr><td style="padding:8px;border-bottom:1px solid #eee">📝 Articles publiés</td><td style="padding:8px;border-bottom:1px solid #eee;font-weight:bold">${stats.published}</td></tr>
    <tr><td style="padding:8px;border-bottom:1px solid #eee">❌ Jobs rejetés</td><td style="padding:8px;border-bottom:1px solid #eee">${stats.rejected} (${rejectRate}%)</td></tr>
    <tr><td style="padding:8px;border-bottom:1px solid #eee">🚨 Quarantainés</td><td style="padding:8px;border-bottom:1px solid #eee">${stats.quarantined}</td></tr>
    <tr><td style="padding:8px;border-bottom:1px solid #eee">🎯 Score qualité moyen</td><td style="padding:8px;border-bottom:1px solid #eee">${qualityStr}</td></tr>
    <tr><td style="padding:8px;border-bottom:1px solid #eee">💰 Coût LLM semaine</td><td style="padding:8px;border-bottom:1px solid #eee">${costStr}</td></tr>
    <tr><td style="padding:8px;border-bottom:1px solid #eee">🌍 Top villes actives</td><td style="padding:8px;border-bottom:1px solid #eee">${villesHtml}</td></tr>
    ${anomalyHtml}
  </table>
  <p style="margin-top:30px;font-size:12px;color:#999">
    Généré automatiquement par AxionIA content-gen — axion-ia.com
  </p>
</body></html>`;
  const text = `Rapport hebdomadaire AxionIA content-gen (${weekLabel})\n\nArticles publiés: ${stats.published}\nJobs rejetés: ${stats.rejected} (${rejectRate}%)\nScore qualité: ${qualityStr}\nCoût LLM: ${costStr}\nAnomalies: ${stats.anomalies.length > 0 ? stats.anomalies.join("; ") : "aucune"}`;
  return { subject, html, text };
}

export async function processJob(job: Job<{ readonly trigger: string }>): Promise<void> {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const weekEnd = new Date();
  const weekLabel = `${since.toLocaleDateString("fr-FR")} → ${weekEnd.toLocaleDateString("fr-FR")}`;

  const stats = await collectWeeklyStats(since);
  // Section « Pilotage » (P9) : absente si le pilotage est éteint ; une panne ne bloque jamais
  // le rapport (lecture seule des tables, aucun appel à Google).
  let section: SectionRapport | null = null;
  try {
    section = construireSectionPilotage(await collecterSectionPilotage(prisma));
  } catch (err) {
    const { nom, code } = resumeErreur(err);
    console.error(`[content-weekly-report-worker] section pilotage ignorée: ${nom}`, code ?? "");
  }
  const { subject, html, text } = ajouterSectionAuCourriel(
    buildEmailHtml(stats, weekLabel),
    section,
  );

  // 🔴 Audit du 2026-08-16 — LE SEUL ENVOI QUI ÉCHAPPAIT AU JOURNAL.
  //
  // C'est l'unique appelant de `sendEmail()` hors de l'entonnoir
  // `enqueueEmail()`. Il ne peut pas y entrer : `enqueueEmail` exige un
  // `EmailJobName` du registre des 75 gabarits, or ce rapport compose son HTML
  // à la volée. Le convertir en gabarit React Email serait disproportionné pour
  // un envoi hebdomadaire à une adresse interne.
  //
  // Mais « hors de l'entonnoir » ne doit pas vouloir dire « invisible ». Sans
  // ce journal, un rapport qui cesse de partir ne laisse aucune trace : ni dans
  // la page « E-mails envoyés », ni pour `verifierSanteEmails()`. On journalise
  // donc à la main ce que le worker d'e-mails aurait journalisé.
  //
  // Le débit, lui, est déjà borné : ce chemin ne passe pas par le limiteur
  // BullMQ de la file `emails`, mais il passe par le transport, dont la soupape
  // `rateDelta`/`rateLimit` a été posée pour exactement ce cas.
  const jobId = `content-weekly-report-${weekEnd.toISOString().slice(0, 10)}`;
  const essai = job.attemptsMade + 1;
  const journal = {
    template: "content-weekly-report",
    recipient: REPORT_TO,
    locale: "fr",
    marketing: false,
    attempts: essai,
    jobId,
  } as const;

  // W1-S6 — seul l'envoi est dans le `try` : rien de ce qui suit un envoi réussi ne doit
  // pouvoir relancer le job (le rapport partirait deux fois).
  let messageId: string;
  try {
    ({ messageId } = await sendEmail({ to: REPORT_TO, subject, html, text }));
  } catch (err) {
    const rienParti = classerEchecEnvoi(err) === "rien_parti";
    // Rien n'est parti et il reste un essai : BullMQ réessaie, le journal n'est pas clos.
    if (rienParti && essai < (job.opts.attempts ?? 1)) throw erreurRelancee(err, false);
    const msg = err instanceof Error ? err.message : String(err);
    await cloturerJournal({
      ...journal,
      status: EmailLogStatus.failed,
      error: msg.slice(0, 2000),
      failedAt: new Date(),
    });
    // Dernier essai, ou issue douteuse (le rapport a pu partir) : jamais de nouvel essai.
    throw erreurRelancee(err, true);
  }
  await cloturerJournal({
    ...journal,
    status: EmailLogStatus.sent,
    providerMessageId: messageId,
    sentAt: new Date(),
  });
}

let workerInstance: Worker | null = null;

export function startContentWeeklyReportWorker(): Worker {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — content-weekly-report-worker cannot start");
  workerInstance = new Worker(QUEUE_NAME, processJob, {
    connection: { url: redisUrl },
    concurrency: 1,
    lockDuration: 120_000,
    removeOnComplete: { count: 52 },
    removeOnFail: { count: 26 },
  });
  workerInstance.on("failed", (job, err) => {
    captureWorkerError("weekly-report", QUEUE_NAME, job, err);
    // Jamais l'objet `err` : un refus du relais y cite l'adresse.
    const code = (err as { code?: unknown }).code;
    console.error(
      `[content-weekly-report-worker] job ${job?.id} failed: ${err.name}` +
        (typeof code === "string" || typeof code === "number" ? ` (${String(code)})` : ""),
    );
  });
  return workerInstance;
}

export async function stopContentWeeklyReportWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
}
