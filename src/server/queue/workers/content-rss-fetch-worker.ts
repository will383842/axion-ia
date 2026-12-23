/**
 * Content Generator — RSS fetch worker (§ 28 v1.7 pipeline 2 actualités).
 *
 * Sprint S+5 P2-3 (2026-05-20) — Migration storage :
 *   - V1.5 (actif)    : lit depuis table dédiée `RssSource` (Prisma model).
 *   - V1 (fallback)   : si la table `RssSource` est vide, fallback transitoire
 *                       sur `ContentGenConfig.key="rss_sources"` (JSON inline)
 *                       + warning log « DEPRECATED ». Sera retiré au prochain
 *                       sprint (1 release de grâce).
 *
 * Pour chaque item nouveau :
 *
 * 1. Vérifie dedup via hash(url + title) → ContentGenJob.idempotencyKey
 * 1bis. (F143) Écarte les doublons de SUJET (même annonce reprise par une autre source) contre les
 *    jobs des 14 derniers jours, tous statuts, et contre les items retenus dans le même passage.
 * 2. Enqueue job content-gen `contentType=blog_from_rss` avec inputPayload
 *    contenant l'item RSS (title + link + publishedAt + summary)
 * 3. Skip si auto-publish désactivé ET score insuffisant (post-gen)
 *
 * Stockage items pollés : ContentGenConfig.key="rss_items_seen" (array hash).
 * V1.5 migrera vers table RssItem propre quand volume > 1000 items.
 */

import { MAX_DEMARRAGES_CRON } from "@/server/queue/lib/max-demarrages-cron";
import {
  plafondActualitesEffectif,
  plafondActualitesSemaineEffectif,
  type PolitiquesRelecture,
} from "@/server/content-gen/quality/relecture-obligatoire";
import { Queue, Worker, type Job } from "bullmq";
import crypto from "node:crypto";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import { prisma } from "@/lib/prisma";
import { ssrfSafeFetch } from "@/lib/ssrf-safe-fetch";
import { readContentGenConfig } from "@/server/actions/content-gen/_settings";
import { redis } from "@/lib/redis";
import { persistContentGenConfig } from "@/server/content-gen/config-store";
import {
  budgetPassage,
  compterActualites,
  comparerParUtilite,
  estUtileDirigeant,
  FENETRE_SEMAINE_JOURS,
  scoreUtiliteDirigeant,
} from "@/server/content-gen/rss/utilite-dirigeant";
import {
  construireSujetCle,
  chargerCorpusActus,
  debutFenetreSujets,
  journaliserEcartes,
  textePourVecteur,
  vecteurSujet,
  type EcarteJournal,
} from "@/server/content-gen/rss/sujet-actualite-io";
import {
  detecterMemeSujet,
  extraireEntites,
  extraireEntitesTitre,
  type SujetActu,
} from "@/server/content-gen/rss/sujet-actualite";
import { parseFeed, type FeedItem } from "@/server/queue/lib/feed-parser";
import type { ContentGenJobPayload } from "./content-gen-worker";

const QUEUE_NAME = "content-rss-fetch";
const SEEN_KEY = "rss_items_seen";
const MAX_SEEN = 5000; // capping pour éviter explosion ContentGenConfig.value
/** F143 — plafond de vecteurs Voyage par passage : au-delà, ou après 60 s cumulées, secours lexical. */
const MAX_VECTEURS_PASSAGE = 20;
const MAX_MS_VECTEURS_PASSAGE = 60_000;

/**
 * Forme runtime d'une source RSS — alignée sur les champs nécessaires au
 * worker (sous-ensemble du modèle Prisma `RssSource` + champs legacy
 * ContentGenConfig pour rétro-compat fallback).
 */
interface RssSource {
  readonly id?: string;
  readonly url: string;
  readonly name: string;
  readonly tags: ReadonlyArray<string>;
  readonly pollIntervalMin: number;
  readonly autoPublish: boolean;
  readonly enabled: boolean;
  readonly verticale?: string | null;
}

function hashItem(url: string, title: string): string {
  return crypto.createHash("sha256").update(`${url}::${title}`).digest("hex").slice(0, 16);
}

// Filtre thématique IA (2026-07-03) — les flux GÉNÉRALISTES (`verticale=null` :
// Capital, Challenges…) injectent des news hors-sujet (politique, faits divers,
// feux de forêt) dans une page « Actualités IA ». On EXIGE qu'un item de ces flux
// matche un terme IA/tech AVANT de créer un job — sinon on le consomme (marqué
// "seen") sans générer, économisant tokens LLM + budget/jour. Les flux
// VERTICALISÉS (`verticale` non-null) sont curés → traités sans ce filtre.
const AI_TOPIC_PHRASES: ReadonlyArray<string> = [
  "intelligence artificielle",
  "artificial intelligence",
  "machine learning",
  "apprentissage automatique",
  "deep learning",
  "apprentissage profond",
  "réseau de neurones",
  "réseaux de neurones",
  "modèle de langage",
  "large language model",
  "ia générative",
  "generative ai",
  "chatgpt",
  "openai",
  "anthropic",
  "gemini",
  "mistral ai",
  "copilot",
  "nvidia",
  "prompt engineering",
  "algorithme",
  "automatisation",
  "agent ia",
  "agents ia",
  "agentique",
  "data science",
  "science des données",
  "vision par ordinateur",
  "computer vision",
  "hugging face",
  "perplexity",
  "midjourney",
  "cybersécurité",
  "cloud computing",
  "chatbot",
  "no-code",
  "saas",
];
// Tokens courts → frontière de mot uniquement (évite « via », « média », « biais »,
// et surtout PAS « ai » qui matcherait « j'ai »/« vrai » en français).
const AI_TOPIC_WORD_RE = /\b(ia|llm|llms|gpt|genai|agi)\b/i;

function isAiRelevant(...texts: ReadonlyArray<string | null | undefined>): boolean {
  const hay = texts
    .filter((t): t is string => Boolean(t))
    .join(" ")
    .toLowerCase();
  if (!hay) return false;
  if (AI_TOPIC_WORD_RE.test(hay)) return true;
  return AI_TOPIC_PHRASES.some((p) => hay.includes(p));
}

async function fetchSource(source: RssSource): Promise<ReadonlyArray<FeedItem>> {
  if (!source.enabled) return [];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  try {
    // Méta-cert 2026-05-15 AGENT 12 P0 OWASP A10 — SSRF mitigation via
    // `ssrfSafeFetch` (DNS lookup + IP privée refusée + redirects validés).
    const res = await ssrfSafeFetch(source.url, {
      headers: { "User-Agent": "Axion-IA-content-gen/1.0 (+https://axion-ia.com)" },
      signal: controller.signal,
    });
    if (!res.ok) {
      console.warn(`[rss-fetch] ${source.url} HTTP ${res.status}`);
      return [];
    }
    const xml = await res.text();
    // Sprint S+4-E (P1-21) — parser universel RSS 2.0 / Atom 1.0 / RDF via
    // `fast-xml-parser`. Remplace l'ancien parser regex naïf qui ignorait
    // silencieusement les sources Atom (Substack, Ghost, Hugo, etc.).
    return parseFeed(xml);
  } catch (err) {
    console.warn(`[rss-fetch] ${source.url} error:`, err);
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

let contentGenQueue: Queue | null = null;

function getContentGenQueue(): Queue {
  if (contentGenQueue) return contentGenQueue;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set");
  contentGenQueue = new Queue("content-gen", { connection: { url: redisUrl } });
  return contentGenQueue;
}

/**
 * Charge les sources RSS depuis la table dédiée `RssSource` (V1.5 storage).
 *
 * Fallback rétro-compat (1 release de grâce) : si la table est vide ET que
 * `ContentGenConfig.key="rss_sources"` contient des entrées, log un warning
 * `DEPRECATED` et utilise le JSON inline. Ce fallback sera retiré au sprint
 * S+6 (cf. P2-3 audit S+5 2026-05-20).
 *
 * Met aussi à jour `lastFetchedAt` après le tick (voir processJob) pour
 * tracer l'activité par source.
 */
async function loadRssSources(): Promise<ReadonlyArray<RssSource>> {
  // Stub-aware (ADR 0026) : si DATABASE_URL contient "stub.invalid" (build SSG
  // GH Actions sans DB), le Proxy Prisma retourne []. Aucun traitement runtime
  // ne devrait passer par cette branche, mais on garde le fallback gracieux.
  let dbRows: ReadonlyArray<{
    id: string;
    url: string;
    name: string;
    enabled: boolean;
    verticale: string | null;
    tags: unknown;
    pollIntervalMin: number;
    autoPublish: boolean;
  }> = [];
  try {
    dbRows = await prisma.rssSource.findMany({
      where: { enabled: true },
      select: {
        id: true,
        url: true,
        name: true,
        enabled: true,
        verticale: true,
        tags: true,
        pollIntervalMin: true,
        autoPublish: true,
      },
    });
  } catch (err) {
    // Table possiblement absente (migration pas encore appliquée) — on tombe
    // dans le fallback ContentGenConfig.
    console.warn(
      `[rss-fetch-worker] prisma.rssSource.findMany failed (table missing?): ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }

  if (dbRows.length > 0) {
    return dbRows.map((r) => ({
      id: r.id,
      url: r.url,
      name: r.name,
      tags: Array.isArray(r.tags) ? (r.tags as ReadonlyArray<string>) : [],
      pollIntervalMin: r.pollIntervalMin,
      autoPublish: r.autoPublish,
      enabled: r.enabled,
      verticale: r.verticale,
    }));
  }

  // Fallback transitoire ContentGenConfig (DEPRECATED — retrait sprint S+6).
  const legacy = await readContentGenConfig<ReadonlyArray<RssSource>>("rss_sources", []);
  if (legacy.length > 0) {
    console.warn(
      `[rss-fetch-worker] DEPRECATED — lecture RSS depuis ContentGenConfig.key="rss_sources" (V1 JSON inline). ` +
        `Migrer les ${legacy.length} sources vers la table RssSource (run \`pnpm tsx prisma/seeds/rss-sources.ts\`). ` +
        `Ce fallback sera retiré sprint S+6.`,
    );
  }
  return legacy;
}

/** Verrou de passage : deux passages simultanés (déploiement qui chevauche, relance) compteraient en même temps. */
const VERROU_CLE = "verrou:rss-fetch";
const VERROU_TTL_S = 900;

async function processJob(_job: Job<{ readonly trigger: string }>): Promise<void> {
  const jeton = crypto.randomUUID();
  try {
    const pris = await redis.set(VERROU_CLE, jeton, "EX", VERROU_TTL_S, "NX");
    if (pris !== "OK") {
      console.log("[rss-fetch-worker] un autre passage est en cours — skip tick");
      return;
    }
  } catch {
    // Fail-safe, comme le comptage : sans verrou on ne peut pas exclure un double comptage.
    console.log("[rss-fetch-worker] verrou Redis indisponible — skip tick par sécurité");
    return;
  }
  try {
    await passage();
  } finally {
    try {
      // Ne relâche que son propre verrou (le TTL a pu expirer et un autre passage le reprendre).
      if ((await redis.get(VERROU_CLE)) === jeton) await redis.del(VERROU_CLE);
    } catch {
      // Le TTL libérera le verrou.
    }
  }
}

async function passage(): Promise<void> {
  // Kill switch hard-gate (P1-7 fix audit opérationnel 2026-05-14).
  // Sans ce check, le RSS fetch continue à crawler les sources tiers et
  // accumuler des items "rss_items_seen" même quand Will a tout coupé.
  const killSwitch = await readContentGenConfig<{ active: boolean }>("kill_switch", {
    active: false,
  });
  if (killSwitch.active) {
    console.log("[rss-fetch-worker] kill switch active, skip tick");
    return;
  }
  const sources = await loadRssSources();
  const seenHashes = new Set(await readContentGenConfig<ReadonlyArray<string>>(SEEN_KEY, []));

  // R1 (2026-12-19) — jusqu'à 5 par semaine (décision du 20/12/2026) ; le plafond lui-même est réglé en console. Budget du passage = min(reste du
  // jour, reste sur 7 jours glissants), au plus 1 par jour. On compte les jobs `blog_from_rss`
  // de TOUS les statuts : un échec ne rouvre pas le quota. Les articles au-delà du budget ne
  // sont PAS marqués « vus » (ils restent éligibles tant qu'ils sont frais).
  const rssPolicies = await readContentGenConfig<
    {
      rssMaxPerDay?: number;
      rssMaxPerWeek?: number;
      rssMaxAgeDays?: number;
    } & PolitiquesRelecture
  >("policies", {});
  // C2 : relecture obligatoire → actualités plafonnées à 2/jour (3 − 1) avant le plafond R1.
  // 0 = pause RSS (jamais relevé), idem pour rssMaxPerWeek = 0.
  const maxPerDay = plafondActualitesEffectif(
    rssPolicies.rssMaxPerDay,
    rssPolicies as PolitiquesRelecture,
  );
  const maxPerWeek = plafondActualitesSemaineEffectif(rssPolicies.rssMaxPerWeek);
  if (maxPerDay <= 0 || maxPerWeek <= 0) {
    console.log("[rss-fetch-worker] actualités en pause (jour ou semaine à 0) — skip tick");
    return;
  }
  const startOfDayUtc = new Date();
  startOfDayUtc.setUTCHours(0, 0, 0, 0);
  const debutSemaine = new Date(Date.now() - FENETRE_SEMAINE_JOURS * 86_400_000);
  // 2026-07-04 — Fail-SAFE : un comptage en échec ne doit jamais restaurer un budget plein.
  // Un échec (hoquet DB) skippe le tick, réessayé au suivant.
  // Lecture bornée sur 7 jours (id, date, payload), filtrée en JS : actualités lancées à la main ou
  // par une campagne comprises, régénérations exclues (cf. `compterActualites`).
  const lues = await prisma.contentGenJob
    .findMany({
      // `cancelled` sans coût : n'a rien produit, ne consomme pas le quota. Un job annulé APRÈS
      // une dépense et un `failed` restent comptés VOLONTAIREMENT : les exclure ouvrirait une
      // boucle de dépenses (arrêt, quota rouvert, nouvel essai payant).
      where: {
        contentType: "blog_from_rss",
        createdAt: { gte: debutSemaine },
        NOT: { status: "cancelled", OR: [{ costUsd: null }, { costUsd: 0 }] },
      },
      select: { id: true, createdAt: true, inputPayload: true },
      orderBy: { createdAt: "desc" },
      take: 2_000,
    })
    .catch(() => null);
  const comptes = lues === null ? null : compterActualites(lues, startOfDayUtc);
  const todayCount = comptes?.jour ?? null;
  const weekCount = comptes?.semaine ?? null;
  if (todayCount === null || weekCount === null) {
    console.log("[rss-fetch-worker] comptage cap indisponible (DB) — skip tick par sécurité");
    return;
  }
  const dailyBudget = budgetPassage({
    maxParJour: maxPerDay,
    maxParSemaine: maxPerWeek,
    dejaAujourdhui: todayCount,
    dejaSurSeptJours: weekCount,
  });
  if (dailyBudget <= 0) {
    console.log(
      `[rss-fetch-worker] cap news atteint (jour ${todayCount}/${Math.min(maxPerDay, 1)}, 7 jours ${weekCount}/${maxPerWeek}) — skip tick`,
    );
    return;
  }

  // Fenêtre de fraîcheur : on ABANDONNE toute news datée plus vieille que
  // `rssMaxAgeDays` (défaut 3 j) — une news traitée plusieurs jours après est
  // périmée. Les items trop vieux sont marqués "seen" (consommés, jamais générés).
  // Les items SANS date sont conservés (impossible de prouver qu'ils sont vieux)
  // mais passent en dernier dans la priorité de tri.
  const maxAgeDays = rssPolicies.rssMaxAgeDays ?? 3;
  const freshnessCutoffMs = Date.now() - maxAgeDays * 86_400_000;

  let totalEnqueued = 0;
  let doublonsSujet = 0;
  let offTopicSkipped = 0;
  let peuUtiles = 0;
  const newSeen: string[] = [];

  // 1. Collecte de TOUS les items nouveaux (non vus) de TOUS les flux + santé source.
  const candidates: Array<{
    item: FeedItem;
    source: RssSource;
    hash: string;
    ts: number | null;
    score: number;
  }> = [];
  for (const source of sources) {
    const items = await fetchSource(source);
    // P2-3 — tracking santé par source (best-effort, ne bloque pas le tick).
    if (source.id) {
      try {
        const now = new Date();
        await prisma.rssSource.update({
          where: { id: source.id },
          data:
            items.length > 0
              ? { lastFetchedAt: now, lastSuccessAt: now, failureCount: 0 }
              : { lastFetchedAt: now, failureCount: { increment: 1 } },
        });
      } catch {
        // Pas de table (legacy fallback) ou row supprimée — no-op.
      }
    }
    for (const item of items) {
      const hash = hashItem(item.link, item.title);
      if (seenHashes.has(hash)) continue;
      // Garde-fou hors-sujet : sur les flux généralistes (verticale=null), on
      // n'accepte que les items IA/tech. Item non pertinent → consommé (seen) sans
      // génération, jamais reconsidéré.
      if (!source.verticale && !isAiRelevant(item.title, item.summary)) {
        seenHashes.add(hash);
        newSeen.push(hash);
        offTopicSkipped++;
        continue;
      }
      // R1 — utilité pour un dirigeant de TPE/PME (gratuit, sans IA). Sous le seuil : consommé
      // (vu) sans génération, jamais reconsidéré.
      const score = scoreUtiliteDirigeant(item.title, item.summary);
      if (!estUtileDirigeant(score)) {
        seenHashes.add(hash);
        newSeen.push(hash);
        peuUtiles++;
        continue;
      }
      candidates.push({
        item,
        source,
        hash,
        ts: item.published ? item.published.getTime() : null,
        score,
      });
    }
  }

  // 2. Fraîcheur : drop des items datés trop vieux (consommés sans génération).
  const fresh: typeof candidates = [];
  let dropped = 0;
  for (const c of candidates) {
    if (c.ts !== null && c.ts < freshnessCutoffMs) {
      seenHashes.add(c.hash);
      newSeen.push(c.hash);
      dropped++;
    } else {
      fresh.push(c);
    }
  }

  // 3. Tri par UTILITÉ décroissante, puis fraîcheur (la plus récente d'abord). Le budget étant
  // de jusqu'à 5 par semaine, on retient les news les plus utiles à un dirigeant, pas les plus
  // récentes. Items sans date → après les datés de même score.
  fresh.sort(comparerParUtilite);

  // 4. Génération jusqu'au budget journalier. Les items frais NON retenus restent
  // non-"seen" → reconsidérés au prochain tick / lendemain TANT qu'ils sont frais
  // (au-delà de maxAgeDays ils seront abandonnés à l'étape 2 — pas de news périmée).
  // F143 — corpus des sujets déjà traités (14 jours, tous statuts), chargé UNE fois. Base en erreur
  // (null) : on continue sans lui, en ne comparant que les items du passage. Ne bloque jamais.
  const corpusSujets: SujetActu[] = (await chargerCorpusActus(debutFenetreSujets())) ?? [];
  const ecartes: EcarteJournal[] = [];
  const vecteurs = { restants: MAX_VECTEURS_PASSAGE, msRestantes: MAX_MS_VECTEURS_PASSAGE };

  for (const { item, source, hash } of fresh) {
    // Budget atteint : on continue seulement pour marquer « vus » les doublons de sujet de ce qui
    // vient d'être retenu (ils le seraient encore demain) ; les autres restent éligibles.
    const budgetAtteint = totalEnqueued >= dailyBudget;

    const resume = (item.summary ?? "").slice(0, 600);
    let vecteur: { emb: number[]; modele: string } | null = null;
    if (vecteurs.restants > 0 && vecteurs.msRestantes > 0) {
      vecteurs.restants--;
      const t0 = Date.now();
      vecteur = await vecteurSujet(textePourVecteur(item.title, resume));
      vecteurs.msRestantes -= Date.now() - t0;
    }
    const entites = extraireEntites(item.title, resume);
    const entitesTitre = extraireEntitesTitre(item.title, resume);
    const doublon = detecterMemeSujet(
      { titreSource: item.title, entites, entitesTitre, emb: vecteur?.emb ?? null },
      corpusSujets,
    );
    if (doublon) {
      seenHashes.add(hash);
      newSeen.push(hash);
      doublonsSujet++;
      let site = source.name;
      try {
        site = new URL(item.link).hostname;
      } catch {
        // Lien illisible : le nom de la source fait foi.
      }
      ecartes.push({
        hash,
        date: new Date().toISOString(),
        titreSource: item.title,
        site,
        lien: item.link || null,
        avecId: doublon.avec.id,
        avecTitre: doublon.avec.titreSource,
        regle: doublon.regle,
        score: Math.round(doublon.score * 1000) / 1000,
        degrade: doublon.degrade,
      });
      continue; // ne consomme PAS le budget
    }
    if (budgetAtteint) continue;

    seenHashes.add(hash);
    newSeen.push(hash);

    // ContentGenJob.queued AVANT enqueue BullMQ (le content-gen-worker attend
    // contentGenJobId au lookup DB). Idempotency `rss-<hash>` → P2002 skip si retry.
    const inputPayload = {
      rssTitle: item.title,
      rssLink: item.link,
      rssPubDate: item.published?.toISOString(),
      rssDescription: item.summary,
      rssSourceName: source.name,
      rssTags: source.tags,
      autoPublish: source.autoPublish,
      rssGuid: item.id,
      ...(item.content ? { rssContent: item.content } : {}),
      ...(item.author ? { rssAuthor: item.author } : {}),
      ...(item.updated ? { rssUpdated: item.updated.toISOString() } : {}),
      ...(item.tags && item.tags.length > 0 ? { rssItemTags: item.tags } : {}),
      // F143 — clé de sujet (champ facultatif : la forme du job BullMQ ne change pas).
      sujetCle: construireSujetCle(item.title, resume, vecteur),
    };
    let contentGenJobId: string | null = null;
    try {
      const dbJob = await prisma.contentGenJob.create({
        data: {
          idempotencyKey: `rss-${hash}`,
          contentType: "blog_from_rss",
          status: "queued",
          priority: 5,
          inputPayload: inputPayload as never,
          targetLocale: "fr",
          targetSearchIntent: "informational",
          primaryProvider: "openai",
          fallbackProvider: "anthropic",
        },
        select: { id: true },
      });
      contentGenJobId = dbJob.id;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("Unique constraint") || msg.includes("P2002")) continue;
      console.warn(`[rss-fetch-worker] DB insert ContentGenJob failed:`, msg);
      continue;
    }

    const payload: ContentGenJobPayload = {
      contentGenJobId,
      contentType: "blog_from_rss",
      targetSearchIntent: "informational",
      inputPayload,
    };
    await getContentGenQueue().add("blog_from_rss", payload, { jobId: `gen-${contentGenJobId}` });
    totalEnqueued++;
    corpusSujets.push({
      id: contentGenJobId,
      titreSource: item.title,
      entites,
      entitesTitre,
      emb: vecteur?.emb ?? null,
      source: "passage",
      nomSite: source.name,
    });
  }
  await journaliserEcartes(ecartes);
  if (doublonsSujet > 0) {
    console.log(`[rss-fetch-worker] ${doublonsSujet} item(s) écarté(s) : même sujet déjà traité`);
  }

  if (offTopicSkipped > 0) {
    console.log(
      `[rss-fetch-worker] ${offTopicSkipped} item(s) hors-sujet IA écarté(s) des flux généralistes`,
    );
  }
  if (peuUtiles > 0) {
    console.log(
      `[rss-fetch-worker] ${peuUtiles} item(s) sous le seuil d'utilité dirigeant écarté(s)`,
    );
  }
  if (dropped > 0) {
    console.log(`[rss-fetch-worker] ${dropped} item(s) périmé(s) (> ${maxAgeDays}j) abandonné(s)`);
  }

  // Cap "seen" cache à MAX_SEEN entries (LRU FIFO trim)
  const allSeen = Array.from(seenHashes);
  const capped = allSeen.length > MAX_SEEN ? allSeen.slice(-MAX_SEEN) : allSeen;
  await persistContentGenConfig(SEEN_KEY, capped, "rss-fetch-worker", "RSS items seen cache");

  console.log(
    `[rss-fetch-worker] ${totalEnqueued} items new from ${sources.length} sources (${newSeen.length} hashes added)`,
  );
}

let workerInstance: Worker | null = null;

export function startRssFetchWorker(): Worker {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — rss-fetch-worker cannot start");
  workerInstance = new Worker(QUEUE_NAME, processJob, {
    connection: { url: redisUrl },
    concurrency: 1, // serial pour éviter de spammer les sources tiers
    lockDuration: 120_000,
    // Un job répétable (cron) dont le verrou expire échappe à maxStalledCount et est rejoué
    // sans fin (BullMQ, moveStalledJobsToWait). maxStartedAttempts le fait échouer AVANT
    // d'appeler le traitement après 3 démarrages. File en `attempts: 1` : 3 suffit.
    maxStartedAttempts: MAX_DEMARRAGES_CRON,
  });
  workerInstance.on("failed", (job, err) => {
    console.error(`[content-rss-fetch-worker] job ${job?.id} failed:`, err);
    captureWorkerError("rss-fetch", QUEUE_NAME, job, err);
  });
  return workerInstance;
}

export async function stopRssFetchWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
  if (contentGenQueue) {
    await contentGenQueue.close();
    contentGenQueue = null;
  }
}
