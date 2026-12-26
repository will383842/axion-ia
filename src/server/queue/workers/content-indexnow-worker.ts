/**
 * Content Generator — IndexNow ping worker (§ 9bis.1 master prompt v1.7).
 *
 * Pingé après chaque publication tier-1 par `content-publish-worker` (Sprint 5+).
 * V1 = endpoint POST direct vers api.indexnow.org. Pas de batching V1 — chaque
 * publication déclenche son propre ping (volume V1 < 100/jour OK).
 *
 * Volume V2 (industrialisation 2150 villes) : passer en batch quotidien 02:00
 * via cron + sitemap diff. Le worker existant `scripts/indexnow-ping.ts` couvre
 * déjà le batch postbuild ; ce worker BullMQ couvre l'événementiel temps réel.
 *
 * Variables d'env nécessaires :
 *   - INDEXNOW_KEY (32 chars min)
 *   - NEXT_PUBLIC_SITE_URL (https://axion-ia.com)
 *
 * No-op silencieux si l'une des deux est manquante.
 */

import { Worker, type Job } from "bullmq";
import { reporterPourCoupeCircuit } from "./lib-pause-coupe-circuit";
import { signalerAuxMoteurs } from "@/lib/indexnow";
import { readContentGenConfig } from "@/server/actions/content-gen/_settings";
import { redis } from "@/lib/redis";
import {
  alertIndexNowFailStreak,
  alertPageServieEcart,
} from "@/server/content-gen/shared/content-gen-alerts";
import {
  controlerPageServie,
  estEcartAlertable,
  estUrlControlable,
} from "@/server/content-gen/shared/controle-page-servie";
import {
  lireSignal,
  noterReponses,
  reponseBing,
  type Reponse,
} from "@/server/content-gen/indexing/rattrapage-actualites";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";

const QUEUE_NAME = "content-indexnow";

// Audit indexation 2026-05-15 P0-10 — compteur Redis fail streak.
// Clé : `indexnow:fail-streak` (TTL 1h). À chaque fail upstream → INCR + TTL refresh.
// Sur succès → DEL. Alerte Telegram déclenchée à 3, 10, 30 fails (escalade).
const FAIL_STREAK_KEY = "indexnow:fail-streak";
const FAIL_STREAK_TTL_SEC = 3600;
const FAIL_STREAK_ALERT_THRESHOLDS = new Set<number>([3, 10, 30]);

async function recordIndexNowFail(reason: string): Promise<void> {
  try {
    const count = await redis.incr(FAIL_STREAK_KEY);
    if (count === 1) {
      await redis.expire(FAIL_STREAK_KEY, FAIL_STREAK_TTL_SEC);
    }
    if (FAIL_STREAK_ALERT_THRESHOLDS.has(count)) {
      await alertIndexNowFailStreak(count, reason);
    }
  } catch (err) {
    console.warn(
      "[indexnow-worker] recordIndexNowFail redis op failed:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

async function resetIndexNowFailStreak(): Promise<void> {
  try {
    await redis.del(FAIL_STREAK_KEY);
  } catch {
    // best-effort
  }
}

export interface IndexNowJobPayload {
  readonly urls: ReadonlyArray<string>;
  readonly origin: "content-gen" | "manual" | "cron";
  /**
   * Posé par CE worker entre deux essais : Bing a déjà pris ces adresses, ou n'a plus de quota. Jamais émis
   * par l'application ; un worker plus ancien l'ignore.
   */
  readonly bingRepondu?: "acceptee" | "attente";
}

async function processJob(job: Job<IndexNowJobPayload>): Promise<void> {
  const { urls, origin } = job.data;

  // Audit 2026-05-15 P1-8 — kill-switch check (évite ping IndexNow sur
  // contenus que Will a paused, propage le signal de pause aux moteurs).
  const killSwitch = await readContentGenConfig<{ active: boolean }>("kill_switch", {
    active: false,
  });
  if (killSwitch.active) {
    console.log(
      `[indexnow-worker] kill switch active, report ${urls.length} urls (origin=${origin})`,
    );
    // Constat 4 : report 15 min (un `return` terminait le ping sans l'envoyer).
    return reporterPourCoupeCircuit(job);
  }

  const key = process.env.INDEXNOW_KEY;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  if (!key || !siteUrl) {
    console.warn(
      `[indexnow-worker] skipped (origin=${origin}, ${urls.length} urls) — INDEXNOW_KEY or NEXT_PUBLIC_SITE_URL missing`,
    );
    return;
  }
  if (urls.length === 0) return;

  // Filter URLs : doit appartenir au siteUrl host
  const host = new URL(siteUrl).host;
  const validUrls = urls.filter((u) => {
    try {
      return new URL(u).host === host;
    } catch {
      return false;
    }
  });
  if (validUrls.length === 0) {
    console.warn(`[indexnow-worker] no valid urls for host ${host}`);
    return;
  }

  // Actualité archivée : on n'envoie qu'aux moteurs qui n'ont pas encore accepté. Aucune autre origine n'est
  // suivie : une publication ne lit rien ici.
  const url = validUrls[0]!;
  const suivi = origin === "cron" && validUrls.length === 1 ? await lireSignal(url) : null;
  const indexnowDejaFait = suivi?.indexnow === null;
  // Essai rejoué parce qu'IndexNow a échoué : renvoyer l'adresse à Bing prendrait à nouveau sur son quota.
  const bingRepondu = job.data.bingRepondu;

  try {
    // Cascade d'endpoints (SSOT `src/lib/indexnow.ts`) : `api.indexnow.org`
    // refuse ce domaine (403 `UserForbiddedToAccessSite`). Sans bascule, chaque
    // publication tier-1 alimentait le streak d'échec sans notifier personne.
    //
    // V1-07 : si aucun endpoint n'accepte, l'API Bing prend le relais (repli) ;
    // le refus est journalisé en structuré et alerté (une fois par heure et par
    // type d'erreur). La forme du job BullMQ ne change pas.
    // Si IndexNow échoue entièrement, `recordIndexNowFail` ci-dessous alerte
    // aussi (3, 10, 30 échecs) : deux alertes pour un même incident, la
    // première signale l'événement, la seconde suit la série.
    const { indexnow: result, bing } = await signalerAuxMoteurs(
      host,
      key,
      validUrls,
      // L'origine suit dans le compteur d'envois Bing (console, onglet « IA et Bing »).
      `content-indexnow:${origin}`,
      {
        // M11 : « toujours ». Microsoft répond 403 à IndexNow et Yandex accepte : en « repli »,
        // Bing direct n'était jamais appelé.
        bing: bingRepondu || suivi?.bing === null ? "jamais" : "toujours",
        timeoutMs: 20_000,
        indexnowDejaFait,
      },
    );
    const reponse = bingRepondu ?? reponseBing(bing);
    if (suivi) {
      const accepte = indexnowDejaFait || Boolean(result?.accepted);
      await noterReponses(
        url,
        suivi,
        { bing: reponse, indexnow: accepte ? "acceptee" : "refusee" },
        accepte || estDernierEssai(job),
      );
    }
    if (indexnowDejaFait) return;
    if (!result?.accepted) {
      const reason = `aucun endpoint accepté sur ${validUrls.length} urls — ${(result?.attempts ?? []).join(" | ")}`;
      console.warn(`[indexnow-worker] ${reason}`);
      // Audit indexation 2026-05-15 P0-10 — track fail streak + alerte Telegram.
      // Constat 4 : on relance (BullMQ réessaie) ; la série d'échecs n'est comptée
      // qu'au dernier essai pour ne pas gonfler les seuils d'alerte (3, 10, 30).
      if (estDernierEssai(job)) await recordIndexNowFail(reason);
      else if (!bingRepondu) await retenirReponseBing(job, reponse, bing?.submitted ?? 0);
      throw new EchecIndexNow(`indexnow: ${reason}`);
    }
    console.log(
      `[indexnow-worker] OK ${validUrls.length} urls pinged (origin=${origin}, endpoint=${result.accepted})`,
    );
    // Succès → reset le streak counter
    await resetIndexNowFailStreak();
  } catch (err) {
    // IndexNow down ne doit pas faire échouer une publication
    if (err instanceof EchecIndexNow) throw err; // déjà compté ci-dessus
    const reason = err instanceof Error ? err.message : String(err);
    console.warn(`[indexnow-worker] error:`, err);
    if (estDernierEssai(job)) await recordIndexNowFail(reason);
    throw err;
  }
  // Hors du try : une erreur du contrôle ne doit jamais être comptée comme un échec IndexNow,
  // ni faire échouer (donc rejouer) un job dont le ping est déjà parti.
  if (origin === "content-gen") await controlerPagesServies(validUrls, siteUrl);
}

/**
 * Contrôle en lecture seule de la page servie, après publication (canonique, image d'en-tête,
 * JSON-LD, Open Graph, sitemap). Un écart est journalisé et signalé, rien n'est dépublié ; ne
 * lève jamais (le ping est déjà parti, un retry le rejouerait). Seul le site lui-même est appelé.
 */
async function controlerPagesServies(urls: ReadonlyArray<string>, siteUrl: string): Promise<void> {
  try {
    const cibles = urls.filter((u) => estUrlControlable(u, siteUrl)).slice(0, 3);
    for (const url of cibles) {
      try {
        const { ecarts } = await controlerPageServie(url, { siteUrl, budgetMs: 60_000 });
        if (ecarts.length === 0) {
          console.log(`[indexnow-worker] page servie conforme : ${new URL(url).pathname}`);
          continue;
        }
        const lignes = ecarts.map((e) => `${e.code} : ${e.detail}`);
        console.warn(
          `[indexnow-worker] page servie : ${ecarts.length} écart(s) ${url} — ${lignes.join(" | ")}`,
        );
        // Les lectures non concluantes (réseau, 5xx) restent au journal : pas d'alerte.
        const alertables = ecarts.filter(estEcartAlertable).map((e) => `${e.code} : ${e.detail}`);
        if (alertables.length > 0 && (await premiereAlerte(url))) {
          await alertPageServieEcart(url, alertables);
        }
      } catch (err) {
        console.warn(
          "[indexnow-worker] contrôle page servie abandonné :",
          err instanceof Error ? err.message : err,
        );
      }
    }
  } catch {
    // Jamais d'échec du job à cause du contrôle.
  }
}

/** Une seule alerte par URL et par 24 h, même si le job est rejoué. Sans Redis : on alerte. */
async function premiereAlerte(url: string): Promise<boolean> {
  try {
    const r = await redis.set(`controle-page-servie:alerte:${url}`, "1", "EX", 86_400, "NX");
    return r === "OK";
  } catch {
    return true;
  }
}

class EchecIndexNow extends Error {}

/**
 * Note dans la tâche que Bing a répondu, avant qu'elle soit rejouée. Un vrai refus (panne, clé) n'est pas noté :
 * il n'a rien pris sur le quota, l'essai suivant retente. Au moins une adresse prise : le lot ne repart pas.
 */
async function retenirReponseBing(
  job: Job<IndexNowJobPayload>,
  reponse: Reponse,
  prises: number,
): Promise<void> {
  const bingRepondu =
    prises > 0 || reponse === "acceptee" ? "acceptee" : reponse === "attente" ? "attente" : null;
  if (!bingRepondu) return;
  try {
    await job.updateData({ ...job.data, bingRepondu });
  } catch (err) {
    console.warn(
      "[indexnow-worker] réponse de Bing non retenue :",
      err instanceof Error ? err.message : String(err),
    );
  }
}

function estDernierEssai(job: Job<IndexNowJobPayload>): boolean {
  const essais = job.opts?.attempts ?? 1;
  return (job.attemptsMade ?? 0) + 1 >= essais;
}

let workerInstance: Worker<IndexNowJobPayload> | null = null;

export function startIndexNowWorker(): Worker<IndexNowJobPayload> {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — indexnow-worker cannot start");
  workerInstance = new Worker<IndexNowJobPayload>(QUEUE_NAME, processJob, {
    connection: { url: redisUrl },
    concurrency: 2,
    lockDuration: 120_000,
    limiter: { max: 30, duration: 60_000 }, // 30/min — IndexNow rate-limit safe
    // P2-23 audit indexation 2026-05-18 — bornage retention Redis :
    // garde 1000 jobs completed + 5000 jobs failed max (BullMQ purge auto).
    // Évite saturation Redis long-terme sur high-volume workers.
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 5000 },
  });
  workerInstance.on("failed", (job, err) => {
    console.error(`[content-indexnow-worker] job ${job?.id} failed:`, err);
    // Sprint S+4-C (audit content-gen deep 2026-05-18 P1-7) — Sentry capture.
    // Le worker absorbe déjà la majorité des fails upstream via try/catch
    // interne (recordIndexNowFail + alertIndexNowFailStreak Telegram), mais
    // les exceptions hors-pipeline (kill switch read, payload malformed,
    // BullMQ retry exhausted) tombent ici. Sentry permet de séparer ces
    // causes infra des fails IndexNow fonctionnels (déjà tracés Redis).
    captureWorkerError("indexnow", QUEUE_NAME, job, err);
  });
  return workerInstance;
}

export async function stopIndexNowWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
}
