/**
 * Content Generator — Unsplash provider (stock images, doctrine v3 2026-05-14).
 *
 * Sprint 1 Day 2 AGT-B → Day 4 image system.
 *
 * Conformité CGU (cf. docs/content-gen/UNSPLASH-COMPLIANCE.md v3) :
 * - Unsplash gratuit autorisé (notre cas = automation sélection, pas dataset/training)
 * - Unsplash+ INTERDIT (filtre strict premium=false + tier!=free defense in depth)
 * - Attribution photographer obligatoire (rendu HTML <figcaption>)
 * - Trigger /photos/:id/download avant utilisation (CGU API §6)
 * - Rate-limit free tier 50/h (Redis bucket — Day 5 V1 réelle, V0 in-memory)
 * - UTM source axion-ia sur tous les liens
 * - Audit trail dans ContentMetric.imageMetadata
 *
 * GenerationRequest contract pour role="stock_image" :
 * - userPrompt = search query (ex: "industrial AI consulting Lyon")
 * - output = JSON serialized { photoId, photoUrl, downloadUrl, alt, attribution }
 */

import {
  ProviderError,
  type GenerationRequest,
  type GenerationResponse,
  type IProvider,
} from "./IProvider";
import { withRetry } from "../lib/retry";
import { readProviderConfig } from "../lib/config-reader";
import { redis } from "@/lib/redis";
import { rankPhotos, type TopicTerm } from "../images/photo-quality";

/**
 * Réponse partielle Unsplash API /search/photos.
 * Doc : https://unsplash.com/documentation#search-photos
 */
interface UnsplashSearchResponse {
  readonly total: number;
  readonly total_pages: number;
  readonly results: ReadonlyArray<UnsplashPhoto>;
}

interface UnsplashPhoto {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly description: string | null;
  readonly alt_description: string | null;
  readonly likes: number;
  /** Présents sur certains résultats de recherche (aide à la mesure de pertinence). */
  readonly tags?: ReadonlyArray<{ readonly title?: string | null }> | null;
  /** Vrai sur photos Unsplash+ (paid tier — interdit pour notre usage). */
  readonly premium?: boolean;
  /** Some endpoints expose `tier` ("free" | "paid"). */
  readonly tier?: string;
  readonly urls: {
    readonly raw: string;
    readonly full: string;
    readonly regular: string;
    readonly small: string;
    readonly thumb: string;
  };
  readonly links: {
    readonly self: string;
    readonly html: string;
    readonly download: string;
    readonly download_location: string;
  };
  readonly user: {
    readonly id: string;
    readonly username: string;
    readonly name: string;
    readonly links: {
      readonly self: string;
      readonly html: string;
    };
  };
}

export interface UnsplashAttribution {
  readonly source: "unsplash";
  readonly photoId: string;
  readonly photographer: string;
  readonly photographerUrl: string;
  readonly photoUrl: string;
  readonly photoCredit: string;
  readonly downloadTriggeredAt: string;
}

export interface UnsplashSelectedPhoto {
  readonly photoId: string;
  readonly width: number;
  readonly height: number;
  readonly alt: string;
  /** URL pour téléchargement vers stockage local + sharp resize. */
  readonly downloadUrl: string;
  /** URL hotlink direct (si on préfère hotlinking au lieu de cache local). */
  readonly hotlinkUrl: string;
  readonly attribution: UnsplashAttribution;
}

const UNSPLASH_API_BASE = "https://api.unsplash.com";
const UTM_PARAMS = "utm_source=axion-ia&utm_medium=referral";

function getApiKey(): string {
  const key = process.env.UNSPLASH_ACCESS_KEY;
  if (!key) {
    throw new ProviderError("UNSPLASH_ACCESS_KEY not set", "auth_failed", "unsplash", false);
  }
  return key;
}

/**
 * In-memory rate-limit bucket par-heure. V1 minimal (sans Redis).
 * Day 5 Sprint 1 V2 : passer à Redis-shared via BullMQ Redis client.
 */
const inMemoryRateBuckets = new Map<string, number>();
const RATE_LIMIT_PER_HOUR = 45; // buffer 5/50 quota free Unsplash

function checkRateLimit(): void {
  const hourKey = new Date().toISOString().slice(0, 13); // "2026-05-14T13"
  const count = (inMemoryRateBuckets.get(hourKey) ?? 0) + 1;
  inMemoryRateBuckets.set(hourKey, count);
  // Nettoie les buckets > 2h pour limiter croissance memoire
  for (const [k] of inMemoryRateBuckets) {
    if (k !== hourKey && k < hourKey.slice(0, 10)) inMemoryRateBuckets.delete(k);
  }
  if (count > RATE_LIMIT_PER_HOUR) {
    throw new ProviderError(
      `Unsplash rate limit reached (${count}/50 this hour)`,
      "rate_limited",
      "unsplash",
      true,
    );
  }
}

/** F131 — délai maximal d'une recherche : sans lui, une API muette tiendrait la tâche sans fin. */
export const DELAI_RECHERCHE_UNSPLASH_MS = 10_000;

/**
 * `fetch` de recherche borné à 10 s. Un dépassement devient une `ProviderError` « timeout »
 * (reprenable), donc suit le chemin d'échec existant (`withRetry`, puis l'erreur remonte).
 */
async function fetchRecherche(url: string, apiKey: string): Promise<Response> {
  try {
    return await fetch(url, {
      headers: { Authorization: `Client-ID ${apiKey}`, "Accept-Version": "v1" },
      signal: AbortSignal.timeout(DELAI_RECHERCHE_UNSPLASH_MS),
    });
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new ProviderError(
        `Unsplash : pas de réponse en ${DELAI_RECHERCHE_UNSPLASH_MS / 1000} s`,
        "timeout",
        "unsplash",
        true,
      );
    }
    throw err;
  }
}

function mapHttpError(status: number, body: string): ProviderError {
  if (status === 401 || status === 403) {
    return new ProviderError(`Unsplash auth: ${body}`, "auth_failed", "unsplash", false);
  }
  if (status === 429) {
    return new ProviderError(`Unsplash rate limited`, "rate_limited", "unsplash", true);
  }
  if (status >= 500) {
    return new ProviderError(`Unsplash server ${status}`, "down", "unsplash", true);
  }
  return new ProviderError(
    `Unsplash error ${status}: ${body.slice(0, 200)}`,
    "unknown",
    "unsplash",
    false,
  );
}

/**
 * Filtre defense-in-depth — refuse toute photo premium / paid-tier (Unsplash+
 * exclu doctrine v3). Retourne la liste filtrée.
 */
function filterFreeOnly(photos: ReadonlyArray<UnsplashPhoto>): UnsplashPhoto[] {
  const filtered: UnsplashPhoto[] = [];
  for (const p of photos) {
    if (p.premium === true) {
      console.warn(`[unsplash] Skipped Unsplash+ photo ${p.id} (premium=true, CGU §3)`);
      continue;
    }
    if (p.tier !== undefined && p.tier !== "free") {
      console.warn(`[unsplash] Skipped paid-tier photo ${p.id} (tier=${p.tier})`);
      continue;
    }
    filtered.push(p);
  }
  return filtered;
}

/**
 * Sélectionne la meilleure photo : tri likes desc + dimension landscape preferée.
 */
function selectBest(photos: UnsplashPhoto[]): UnsplashPhoto {
  if (photos.length === 0) {
    throw new ProviderError(
      "No free Unsplash photos available for query",
      "invalid_response",
      "unsplash",
      false,
    );
  }
  // Top 10 likes triés + bonus landscape (ratio width/height > 1.2)
  const sorted = [...photos].sort((a, b) => b.likes - a.likes).slice(0, 10);
  const landscape = sorted.filter((p) => p.width / p.height > 1.2);
  const candidate = landscape[0] ?? sorted[0];
  if (!candidate) {
    throw new ProviderError(
      "Unable to select best Unsplash photo",
      "invalid_response",
      "unsplash",
      false,
    );
  }
  return candidate;
}

// ─── Anti-doublon d'images inter-articles (2026-07-01) ───────────────────────
// Problème : `selectBest` prend toujours la photo n°1 (likes desc) → deux articles
// du même thème (ex. « formation ia » sur 300 villes) reçoivent la MÊME photo.
// Correctif en 2 temps, FAIL-OPEN (si Redis indispo, on garde au moins la variation) :
//   1. Variation par article : on pioche dans le TOP-N (pas juste le n°1), à un
//      index dérivé d'un seed stable (jobId+query) → chaque article varie.
//   2. Mémoire des photos récemment servies (sorted set Redis, fenêtre 30 j) :
//      on saute les photoId déjà utilisés pour ne pas les répéter.
const RECENT_USED_KEY = "cg:unsplash:recent";
const RECENT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000; // 30 jours
const VARIATION_POOL_SIZE = 15;

/** Hash déterministe string → entier positif (seed de rotation). */
function hashSeed(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) h = (h * 31 + input.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/**
 * Sélectionne une photo variée + non récemment servie. Réutilise `selectBest`
 * pour la validation « aucune photo » (throw cohérent). FAIL-OPEN sur Redis.
 */
async function selectWithVariation(photos: UnsplashPhoto[], seed: number): Promise<UnsplashPhoto> {
  const best = selectBest(photos); // throw si liste vide (contrat inchangé)
  const sorted = [...photos].sort((a, b) => b.likes - a.likes).slice(0, VARIATION_POOL_SIZE);
  const landscape = sorted.filter((p) => p.width / p.height > 1.2);
  const pool = landscape.length > 0 ? landscape : sorted;
  if (pool.length <= 1) return best;

  // Photos déjà servies récemment (fail-open : Redis indispo/stub → set vide).
  let recent = new Set<string>();
  try {
    const cutoff = Date.now() - RECENT_WINDOW_MS;
    await redis.zremrangebyscore(RECENT_USED_KEY, 0, cutoff); // purge la fenêtre glissante
    const members = (await redis.zrange(RECENT_USED_KEY, 0, -1)) as string[] | null;
    if (Array.isArray(members)) recent = new Set(members);
  } catch {
    // Redis indisponible → on conserve la seule variation par seed.
  }

  const start = seed % pool.length;
  let chosen: UnsplashPhoto | undefined;
  for (let i = 0; i < pool.length; i++) {
    const cand = pool[(start + i) % pool.length];
    if (cand && !recent.has(cand.id)) {
      chosen = cand;
      break;
    }
  }
  // Toutes les photos du pool ont déjà été servies → on retombe sur la rotation
  // par seed (variée) plutôt que de bloquer.
  if (!chosen) chosen = pool[start] ?? best;

  try {
    await redis.zadd(RECENT_USED_KEY, Date.now(), chosen.id);
  } catch {
    // best-effort — l'échec d'enregistrement ne doit jamais casser la génération.
  }
  return chosen;
}

/**
 * Trigger l'endpoint /photos/:id/download — OBLIGATION CGU API §6.
 * Non-blocking : si Unsplash répond une erreur, on log mais on continue
 * (le contenu reste utilisable, mais on doit signaler le miss).
 */
async function triggerDownloadTracking(downloadLocation: string, apiKey: string): Promise<void> {
  try {
    const res = await fetch(downloadLocation, {
      headers: { Authorization: `Client-ID ${apiKey}` },
    });
    if (!res.ok) {
      console.warn(`[unsplash] download trigger non-OK ${res.status} (CGU §6 best-effort)`);
    }
  } catch (err) {
    console.warn(`[unsplash] download trigger failed: ${err instanceof Error ? err.message : err}`);
  }
}

function buildAttribution(photo: UnsplashPhoto): UnsplashAttribution {
  const photographer = photo.user.name || photo.user.username;
  return {
    source: "unsplash",
    photoId: photo.id,
    photographer,
    photographerUrl: `${photo.user.links.html}?${UTM_PARAMS}`,
    photoUrl: `https://unsplash.com/photos/${photo.id}?${UTM_PARAMS}`,
    photoCredit: `Photo de ${photographer} sur Unsplash`,
    downloadTriggeredAt: new Date().toISOString(),
  };
}

export interface QualityPhotoRequest {
  readonly jobId: string;
  /** Requête de recherche (anglais de préférence). */
  readonly query: string;
  /** Termes du sujet pour mesurer la pertinence (cf. `buildTopic`). */
  readonly terms: readonly TopicTerm[];
  /**
   * Portier anti-doublon : appelé avec l'URL de chaque candidate, dans l'ordre
   * du meilleur au moins bon ; la première acceptée gagne (et est réservée).
   */
  readonly accept: (urlRegular: string) => Promise<boolean>;
  /** Page de résultats (1 par défaut). */
  readonly page?: number;
  /** Reçoit le nombre de pages disponibles pour cette requête. */
  readonly onTotalPages?: (total: number) => void;
}

/**
 * Recherche qualité (CONTENT_IMAGES_QUALITE actif) : UN seul appel API, 20
 * résultats, filtrage taille/paysage/capture, note de pertinence, tri par
 * pertinence puis likes, rejet des photos déjà utilisées. Retourne null si rien
 * de pertinent et d'inutilisé (jamais de photo hors sujet) ; lève ProviderError
 * pour les erreurs d'API (le caller les traite comme « pas de photo »).
 * Attribution photographe + trigger de téléchargement (CGU §6) conservés.
 */
export async function findQualityUnsplashPhoto(
  req: QualityPhotoRequest,
): Promise<UnsplashSelectedPhoto | null> {
  const config = await readProviderConfig("unsplash");
  if (!config.enabled) {
    throw new ProviderError(
      "Unsplash provider disabled in DB (cf. UNSPLASH-COMPLIANCE.md)",
      "auth_failed",
      "unsplash",
      false,
    );
  }
  checkRateLimit();
  const apiKey = getApiKey();
  const query = req.query.trim();
  if (!query) return null;

  const url = new URL(`${UNSPLASH_API_BASE}/search/photos`);
  url.searchParams.set("query", query);
  url.searchParams.set("orientation", "landscape");
  url.searchParams.set("content_filter", "high");
  url.searchParams.set("per_page", "20");
  if (req.page && req.page > 1) url.searchParams.set("page", String(req.page));

  const search: UnsplashSearchResponse = await withRetry(async () => {
    const res = await fetchRecherche(url.toString(), apiKey);
    if (!res.ok) throw mapHttpError(res.status, await res.text());
    return (await res.json()) as UnsplashSearchResponse;
  });

  req.onTotalPages?.(search.total_pages);
  const ranked = rankPhotos(filterFreeOnly(search.results ?? []), req.terms);
  let chosen: UnsplashPhoto | null = null;
  for (const { photo } of ranked) {
    if (await req.accept(photo.urls.regular)) {
      chosen = photo;
      break;
    }
  }
  if (!chosen) return null;

  await triggerDownloadTracking(chosen.links.download_location, apiKey);
  return {
    photoId: chosen.id,
    width: chosen.width,
    height: chosen.height,
    alt: chosen.alt_description || chosen.description || query,
    downloadUrl: chosen.urls.regular,
    hotlinkUrl: chosen.urls.regular,
    attribution: buildAttribution(chosen),
  };
}

export const unsplashProvider: IProvider = {
  key: "unsplash",
  supportedRoles: ["stock_image"],

  async generate(req: GenerationRequest): Promise<GenerationResponse> {
    if (req.role !== "stock_image") {
      throw new ProviderError(
        `Unsplash supports stock_image only (got '${req.role}')`,
        "unknown",
        "unsplash",
        false,
      );
    }

    const config = await readProviderConfig("unsplash");
    if (!config.enabled) {
      throw new ProviderError(
        "Unsplash provider disabled in DB (cf. UNSPLASH-COMPLIANCE.md)",
        "auth_failed",
        "unsplash",
        false,
      );
    }

    checkRateLimit();
    const apiKey = getApiKey();
    const query = req.userPrompt.trim();
    if (!query) {
      throw new ProviderError(
        "Unsplash search query empty (userPrompt)",
        "invalid_response",
        "unsplash",
        false,
      );
    }

    const url = new URL(`${UNSPLASH_API_BASE}/search/photos`);
    url.searchParams.set("query", query);
    url.searchParams.set("orientation", "landscape");
    url.searchParams.set("content_filter", "high"); // anti-NSFW
    url.searchParams.set("per_page", "30");

    const startedAt = Date.now();

    const search: UnsplashSearchResponse = await withRetry(async () => {
      const res = await fetchRecherche(url.toString(), apiKey);
      if (!res.ok) {
        const body = await res.text();
        throw mapHttpError(res.status, body);
      }
      return (await res.json()) as UnsplashSearchResponse;
    });

    const free = filterFreeOnly(search.results);
    // Variation + anti-doublon inter-articles (seed stable = jobId + requête).
    const chosen = await selectWithVariation(free, hashSeed(`${req.jobId ?? ""}:${query}`));

    // CGU API §6 — trigger download obligatoire (best-effort, n'arrête pas le pipeline)
    await triggerDownloadTracking(chosen.links.download_location, apiKey);

    const attribution = buildAttribution(chosen);
    const altText = chosen.alt_description || chosen.description || query;

    const selected: UnsplashSelectedPhoto = {
      photoId: chosen.id,
      width: chosen.width,
      height: chosen.height,
      alt: altText,
      downloadUrl: chosen.urls.regular,
      hotlinkUrl: chosen.urls.regular,
      attribution,
    };

    const durationMs = Date.now() - startedAt;

    return {
      provider: "unsplash",
      model: config.model,
      output: JSON.stringify(selected),
      tokensInput: 0,
      tokensOutput: 0,
      costUsd: 0, // free tier
      durationMs,
    };
  },

  async healthCheck(): Promise<boolean> {
    if (!process.env.UNSPLASH_ACCESS_KEY) return false;
    try {
      const config = await readProviderConfig("unsplash");
      if (!config.enabled) return false;
      // Health check très léger : GET /me (renvoie 200 ou 401)
      const res = await fetch(`${UNSPLASH_API_BASE}/me`, {
        headers: { Authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}` },
      });
      // Unsplash returns 401 on Client-ID requests to /me — that's OK pour healthcheck simple.
      // On veut juste valider que l'endpoint répond (pas 5xx).
      return res.status < 500;
    } catch {
      return false;
    }
  },
};
