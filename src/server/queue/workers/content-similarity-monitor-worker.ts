/**
 * Content Generator — Similarity monitor worker (§ 25.5 couche C v1.7).
 *
 * Cron quotidien 04:30 UTC. Scanne les articles tier-1 + tier-2 publiés
 * récemment (30 derniers jours) et calcule pour chaque paire :
 *  - Jaccard token similarity sur titres (rapide, déterministe)
 *  - Cosine sur embeddings KB (si VOYAGE_API_KEY dispo, sinon skip)
 *
 * Stocke les top 100 paires en ContentGenConfig.key="similarity_pairs"
 * (transitoire V1 — V1.5 table SimilarityPair dédiée).
 *
 * Bulk actions (archiver / fusionner / ignorer) restent UI-driven via
 * /similarity-monitor admin (Sprint 5).
 */

import { MAX_DEMARRAGES_CRON } from "@/server/queue/lib/max-demarrages-cron";
import { Worker, type Job } from "bullmq";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import { prisma } from "@/lib/prisma";
import { readContentGenConfig } from "@/server/actions/content-gen/_settings";
import { persistContentGenConfig } from "@/server/content-gen/config-store";
import { CLE_PAIRES_SIMILAIRES, type PaireSimilaire } from "@/server/content-gen/paires-similaires";

const QUEUE_NAME = "content-similarity-monitor";

// 🔑 La forme des paires est déclarée dans `paires-similaires.ts`, pas ici : la
// page « Détection de doublons » lit la même clé et doit lire la MÊME forme.

function tokenize(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .replace(/[^a-zà-ÿ0-9\s]/gi, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 3),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

const LIMITE_JOBS = 2000;
const NB_PAIRES_GARDEES = 100;
const SEUIL_JACCARD = 0.5;
/** Rend la main à la boucle d'événements toutes les N lignes (renouvellement du verrou BullMQ). */
const RENDRE_LA_MAIN_TOUTES_LES = 50;

interface LigneTitre {
  readonly id: string;
  readonly contentType: string;
  readonly anchorVilleSlug: string | null;
  readonly title: string | null;
}

export interface DocTitre {
  readonly id: string;
  readonly contentType: string;
  readonly anchorVilleSlug: string | null;
  readonly title: string;
  readonly tokens: Set<string>;
}

/**
 * Compare toutes les paires (O(n²)) mais ne garde au fil de l'eau que les
 * `NB_PAIRES_GARDEES` meilleures. Résultat identique à « tout accumuler puis
 * trier (stable) par Jaccard décroissant et couper » : à score égal, la paire
 * générée en premier passe devant. `total` compte les paires ≥ seuil sans les stocker.
 */
export async function meilleuresPaires(
  docs: ReadonlyArray<DocTitre>,
): Promise<{ top: PaireSimilaire[]; total: number }> {
  const top: PaireSimilaire[] = [];
  let total = 0;
  for (let i = 0; i < docs.length; i++) {
    if (i > 0 && i % RENDRE_LA_MAIN_TOUTES_LES === 0) {
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
    const a = docs[i]!;
    for (let j = i + 1; j < docs.length; j++) {
      const b = docs[j]!;
      const score = jaccard(a.tokens, b.tokens);
      if (score < SEUIL_JACCARD) continue;
      total++;
      // Position d'insertion : après toutes les paires de score >= (les plus anciennes gagnent l'égalité).
      let pos = top.length;
      while (pos > 0 && top[pos - 1]!.jaccard < score) pos--;
      if (pos >= NB_PAIRES_GARDEES) continue;
      top.splice(pos, 0, {
        jobIdA: a.id,
        jobIdB: b.id,
        contentTypeA: a.contentType,
        contentTypeB: b.contentType,
        titleA: a.title,
        titleB: b.title,
        anchorVilleA: a.anchorVilleSlug,
        anchorVilleB: b.anchorVilleSlug,
        jaccard: score,
        detectedAt: new Date().toISOString(),
      });
      if (top.length > NB_PAIRES_GARDEES) top.pop();
    }
  }
  return { top, total };
}

async function processJob(_job: Job<{ readonly trigger: string }>): Promise<void> {
  // Kill switch hard-gate (P1-7 fix audit opérationnel 2026-05-14).
  // Le similarity-monitor lit/écrit le corpus existant — neutral mais on coupe
  // par cohérence (audit batch global Will).
  const killSwitch = await readContentGenConfig<{ active: boolean }>("kill_switch", {
    active: false,
  });
  if (killSwitch.active) {
    console.log("[similarity-monitor-worker] kill switch active, skip tick");
    return;
  }

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  // Seul le titre sert : on le lit côté Postgres au lieu de charger `outputJsonRaw`
  // entier (plusieurs Mo × 2 000 jobs). Mêmes filtres, même limite ; ORDER BY "id" ASC
  // explicite : Prisma l'ajoutait d'office avec `take`, et sans tri LIMIT rend un
  // échantillon non déterministe. Titre absent ou non-chaîne → '' (écarté ensuite, < 5).
  const jobs = await prisma.$queryRaw<LigneTitre[]>`
    SELECT
      "id",
      "contentType"::text AS "contentType",
      "anchorVilleSlug",
      CASE
        WHEN jsonb_typeof("outputJsonRaw") = 'object'
         AND jsonb_typeof("outputJsonRaw" -> 'title') = 'string'
        THEN "outputJsonRaw" ->> 'title'
        ELSE ''
      END AS "title"
    FROM "content_gen_jobs"
    WHERE "status" = ${"published"}::"ContentGenJobStatus"
      AND "completedAt" >= ${thirtyDaysAgo}
    ORDER BY "id" ASC
    LIMIT ${LIMITE_JOBS}
  `;

  const docs: DocTitre[] = [];
  for (const j of jobs) {
    const title = typeof j.title === "string" ? j.title : "";
    if (title.length < 5) continue;
    docs.push({
      id: j.id,
      contentType: j.contentType,
      anchorVilleSlug: j.anchorVilleSlug,
      title,
      tokens: tokenize(title),
    });
  }

  const { top, total } = await meilleuresPaires(docs);

  await persistContentGenConfig(
    CLE_PAIRES_SIMILAIRES,
    top,
    "similarity-monitor-worker",
    `Top ${top.length}/100 paires similaires détectées (Jaccard >= 0.5)`,
  );

  console.log(
    `[similarity-monitor] scanned ${docs.length} docs, ${total} pairs >= 0.5 Jaccard, top 100 stored.`,
  );
}

let workerInstance: Worker | null = null;

export function startSimilarityMonitorWorker(): Worker {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — similarity-monitor cannot start");
  workerInstance = new Worker(QUEUE_NAME, processJob, {
    connection: { url: redisUrl },
    concurrency: 1,
    lockDuration: 120_000,
    // Un job répétable (cron) dont le verrou expire échappe à maxStalledCount et est rejoué
    // sans fin (BullMQ, moveStalledJobsToWait). maxStartedAttempts le fait échouer AVANT
    // d'appeler le traitement après 3 démarrages. File en `attempts: 1` : 3 suffit.
    maxStartedAttempts: MAX_DEMARRAGES_CRON,
  });
  workerInstance.on("failed", (job, err) => {
    console.error(`[similarity-monitor] job ${job?.id} failed:`, err);
    captureWorkerError("similarity-monitor", QUEUE_NAME, job, err);
  });
  return workerInstance;
}

export async function stopSimilarityMonitorWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
}
