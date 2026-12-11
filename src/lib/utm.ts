// UTM helpers — Sprint X.18 / Booking V1.
//
// Extraction des params UTM depuis URL + persistance cookie pour préserver
// l'attribution multi-pages (visiteur arrive sur /interventions via Google
// Ads → 3 clics plus tard à /reserver → on veut garder utm_source=google).
//
// Pas de PII collectée. Doctrine privacy-first cohérente avec Plausible
// (qui ignore par défaut les UTM sauf si activés).
//
// SOURCE :
//   - 04-PLAN-EXECUTION Sprint X.18 § « Périmètre — Persistence tracking »

import { normaliserCheminArrivee, DUREE_ARRIVEE_JOURS, type Arrivee } from "./arrivee";

const UTM_COOKIE = "axion_utm";
const COOKIE_TTL_DAYS = 30; // standard attribution window

/**
 * Marqueur des valeurs posées APRÈS consentement (`POST /api/utm-consent`,
 * 2026-10-26). L'ancien proxy posait le même cookie, 30 jours, SANS accord et
 * sans ce champ : `deserializeUtmCookie` ignore toute valeur qui ne le porte
 * pas, si bien qu'un reliquat de l'ancien régime n'est plus jamais lu.
 */
const UTM_COOKIE_VERSION = 2;

export interface UtmParams {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
}

/** Liste blanche des cinq clés — aussi lue par la bannière (`CookieConsent`). */
export const UTM_KEYS: ReadonlyArray<keyof UtmParams> = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
];

/**
 * Parse UTM params depuis une URLSearchParams ou string.
 * Retourne `{}` si aucun param UTM trouvé.
 */
export function parseUtmFromUrl(input: URLSearchParams | URL | string): UtmParams {
  const params =
    input instanceof URLSearchParams
      ? input
      : input instanceof URL
        ? input.searchParams
        : new URL(input, "http://placeholder").searchParams;

  const out: UtmParams = {};
  for (const key of UTM_KEYS) {
    const v = params.get(key);
    if (v && v.length > 0 && v.length <= 200) {
      // Sanitize : alphanum + tirets/underscores/points/espaces. Reject injection.
      const sanitized = v.replace(/[^\w\s.\-/+]/g, "").trim();
      if (sanitized) out[key] = sanitized;
    }
  }
  return out;
}

/**
 * Sérialise UtmParams en cookie value (base64url de JSON).
 * Format léger pour respecter la limite cookie 4KB. Porte `v: 2` : seule une
 * valeur marquée est relue (cf. `UTM_COOKIE_VERSION`).
 */
export function serializeUtmCookie(utm: UtmParams, arrivee?: Arrivee | null): string {
  const json = JSON.stringify({ ...utm, ...(arrivee ? { arrivee } : {}), v: UTM_COOKIE_VERSION });
  // Use btoa (Edge runtime + browser) — base64 simple suffit ici (pas signé).
  if (typeof btoa === "function") {
    return btoa(json).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  // Fallback Node : Buffer
  return Buffer.from(json, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function decoderCookie(value: string): Record<string, unknown> | null {
  try {
    const padded = value
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(value.length + ((4 - (value.length % 4)) % 4), "=");
    const json =
      typeof atob === "function" ? atob(padded) : Buffer.from(padded, "base64").toString("utf-8");
    const parsed = JSON.parse(json) as unknown;
    if (
      parsed &&
      typeof parsed === "object" &&
      (parsed as Record<string, unknown>).v === UTM_COOKIE_VERSION
    ) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export function deserializeUtmCookie(value: string): UtmParams {
  const parsed = decoderCookie(value);
  const out: UtmParams = {};
  if (!parsed) return out;
  for (const key of UTM_KEYS) {
    const v = parsed[key];
    if (typeof v === "string" && v.length > 0 && v.length <= 200) out[key] = v;
  }
  return out;
}

/**
 * C7a — l'arrivée {pa, ca, le} portée par le cookie, ou `null` : absente, de forme douteuse
 * (revalidée à CHAQUE lecture : le cookie est signé de rien) ou plus vieille que 30 jours.
 */
export function deserializeArrivee(value: string, maintenant: Date = new Date()): Arrivee | null {
  const a = decoderCookie(value)?.arrivee as Record<string, unknown> | undefined;
  if (!a || typeof a !== "object") return null;
  const pa = normaliserCheminArrivee(a.pa);
  const ca = a.ca;
  const le = a.le;
  if (!pa || typeof ca !== "string" || !/^[a-z]{1,20}$/.test(ca)) return null;
  if (typeof le !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(le)) return null;
  const jour = Date.parse(`${le}T00:00:00Z`);
  if (!Number.isFinite(jour)) return null;
  if (maintenant.getTime() - jour > DUREE_ARRIVEE_JOURS * 24 * 60 * 60 * 1000) return null;
  return { pa, ca, le };
}

/** Lecture côté Server Action / Route : l'arrivée du cookie `axion_utm`, ou `null`. */
export function readArriveeCookie(cookieValue: string | undefined): Arrivee | null {
  return cookieValue ? deserializeArrivee(cookieValue) : null;
}

/**
 * Header `Set-Cookie` du cookie de provenance. Émis UNIQUEMENT par
 * `POST /api/utm-consent`, que la bannière appelle après « Accepter » : le
 * cookie n'est pas strictement nécessaire (décision de Will, 2026-10-26).
 *
 * Attribution window : 30 jours (standard marketing).
 *
 * Attributes :
 *   - SameSite=Lax  → suit navigation depuis ads cross-site
 *   - Secure        → HTTPS only
 *   - HttpOnly      → indispo JS client (anti-XSS vol attribution)
 *   - Path=/        → toutes les routes
 */
export function buildUtmSetCookie(utm: UtmParams, arrivee?: Arrivee | null): string {
  const value = serializeUtmCookie(utm, arrivee);
  const maxAge = COOKIE_TTL_DAYS * 24 * 60 * 60;
  return `${UTM_COOKIE}=${value}; Max-Age=${maxAge}; Path=/; SameSite=Lax; Secure; HttpOnly`;
}

/** Header `Set-Cookie` qui efface le cookie — `DELETE /api/utm-consent`. */
export function buildUtmClearCookie(): string {
  return `${UTM_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax; Secure; HttpOnly`;
}

/**
 * Lecture côté Server Action (depuis `cookies()` Next).
 */
export function readUtmCookie(cookieValue: string | undefined): UtmParams {
  if (!cookieValue) return {};
  return deserializeUtmCookie(cookieValue);
}

export const UTM_COOKIE_NAME = UTM_COOKIE;
