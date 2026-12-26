/**
 * Google Search Console API client — OAuth refresh token flow.
 *
 * Activation Sprint 10.5 (2026-05-15). L'auth est faite via OAuth Desktop client
 * + refresh_token long-lived (setup hors-band conv parallèle GSC). Les 4 env
 * vars sont injectées en prod via Coolify :
 *
 *  - `GSC_OAUTH_CLIENT_ID` (OAuth Desktop client)
 *  - `GSC_OAUTH_CLIENT_SECRET`
 *  - `GSC_OAUTH_REFRESH_TOKEN` (refresh long-lived obtenu via gsc-oauth-init.mjs)
 *  - `GSC_PROPERTY_URL` (ex: `sc-domain:axion-ia.com`)
 *
 * Pas de SDK `googleapis` requis — 2 endpoints HTTP suffisent. Évite +5 MB
 * de deps + lazy-load possible si voie 3 future.
 *
 * Cache access_token in-memory durée TTL (~55 min de marge sous 1h Google).
 * Re-fetch automatique si expiré.
 *
 * Doc : <https://developers.google.com/webmaster-tools/v1/searchanalytics/query>
 *
 * P-gsc-10 : `SEO_GOOGLE_COMPTE_SERVICE_ENABLED="true"` remplace ce jeton personnel par un compte de
 * service en lecture seule (`src/server/google-compte-service`), sans aucun retour au jeton personnel.
 */

import {
  compteServiceActif,
  CompteServiceError,
  compteServiceUtilisable,
  jetonCompteService,
  signalerEcritureRefusee,
  suivreRefusGoogle,
} from "@/server/google-compte-service";
import { appelsGscReportes, noterAppelGsc } from "./gsc-quota";
import { resoudreSiteUrl } from "@/server/seo-pilotage/adaptateur/propriete";

interface CachedAccessToken {
  readonly token: string;
  readonly expiresAt: number; // epoch ms
}

let cachedToken: CachedAccessToken | null = null;

const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
const WEBMASTERS_API = "https://www.googleapis.com/webmasters/v3";

class GscOauthError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = "GscOauthError";
  }
}

/**
 * Délai maximal d'une inspection, jeton COMPRIS. Sans lui, un Google muet bloque la file du pilotage et
 * empêche l'arrêt propre du worker, qui dispose de 30 s. Deux délais séparés s'additionnaient (40 s).
 */
const DELAI_APPEL_GOOGLE_MS = 20_000;

/** Rend `p`, ou lève à l'échéance. `p` continue seul : un jeton lent sert encore à l'appel suivant. */
async function avantEcheance<T>(p: Promise<T>, echeance: AbortSignal): Promise<T> {
  let couper = (): void => undefined;
  const coupure = new Promise<never>((_ok, refuser) => {
    couper = () => refuser(new Error("délai dépassé"));
  });
  if (echeance.aborted) couper();
  else echeance.addEventListener("abort", couper, { once: true });
  try {
    return await Promise.race([p, coupure]);
  } finally {
    echeance.removeEventListener("abort", couper);
  }
}

/**
 * Refresh access_token via OAuth refresh_token flow.
 * Cache 55 min (sous 1h Google TTL) pour mutualiser entre les ~500 articles
 * d'un même run du worker keyword-sync.
 */
async function getAccessToken(fetchImpl: typeof fetch = fetch): Promise<string> {
  if (compteServiceActif()) return jetonCompteService("lecture", { fetchImpl });
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.token;
  }

  const clientId = process.env["GSC_OAUTH_CLIENT_ID"];
  const clientSecret = process.env["GSC_OAUTH_CLIENT_SECRET"];
  const refreshToken = process.env["GSC_OAUTH_REFRESH_TOKEN"];

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "GSC OAuth credentials missing — set GSC_OAUTH_CLIENT_ID, GSC_OAUTH_CLIENT_SECRET, GSC_OAUTH_REFRESH_TOKEN",
    );
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetchImpl(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    signal: AbortSignal.timeout(DELAI_APPEL_GOOGLE_MS),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new GscOauthError(
      `GSC OAuth refresh failed: ${res.status} ${text.slice(0, 200)}`,
      res.status,
    );
  }

  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new GscOauthError("GSC OAuth response missing access_token", null);
  }

  // Cache 55 min (Google TTL = 1h, marge 5 min).
  const ttlMs = (data.expires_in ?? 3600) * 1000 - 5 * 60_000;
  cachedToken = { token: data.access_token, expiresAt: Date.now() + ttlMs };
  return data.access_token;
}

/** Les identifiants du mode choisi sont là. Compte de service allumé mais clé invalide : alerte, et faux. */
function authentificationPrete(): boolean {
  if (compteServiceActif()) return compteServiceUtilisable();
  return Boolean(
    process.env["GSC_OAUTH_CLIENT_ID"] &&
    process.env["GSC_OAUTH_CLIENT_SECRET"] &&
    process.env["GSC_OAUTH_REFRESH_TOKEN"],
  );
}

/** Corps d'erreur pour le journal : jamais recopié avec le compte de service (il peut citer le compte). */
async function corpsPourJournal(res: Response): Promise<string> {
  return compteServiceActif() ? "" : res.text().catch(() => "");
}

/**
 * GSC searchAnalytics row format.
 * `keys` ordering match l'ordre des `dimensions` envoyé en query.
 */
export interface GscSearchRow {
  readonly keys: ReadonlyArray<string>;
  readonly clicks: number;
  readonly impressions: number;
  readonly ctr: number;
  readonly position: number;
}

/**
 * Top keywords pour une URL spécifique sur les N derniers jours.
 * Skip silencieux + return null si credentials absents (V1 graceful degrade).
 *
 * @param targetUrl  URL canonique de la page (ex: https://axion-ia.com/fr/blog/abc)
 * @param daysWindow Fenêtre lookback (28 = standard SEO mensuel)
 * @param topN       Nombre max de keywords retournés (10 = doctrine V1)
 */
export async function gscTopKeywordsForUrl(
  targetUrl: string,
  daysWindow = 28,
  topN = 10,
  propriete?: string,
): Promise<ReadonlyArray<{
  keyword: string;
  position: number;
  ctr: number;
  impressions: number;
  clicks: number;
}> | null> {
  const propertyUrl = resoudreSiteUrl(propriete);
  if (!propertyUrl) return null;

  // Test des autres credentials avant l'appel coûteux.
  if (!authentificationPrete()) return null;

  let accessToken: string;
  try {
    accessToken = await getAccessToken();
  } catch (err) {
    console.error("[gsc-client] OAuth refresh failed:", err);
    return null;
  }

  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - daysWindow * 86_400_000);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  const query = {
    startDate: fmt(startDate),
    endDate: fmt(endDate),
    dimensions: ["query"],
    dimensionFilterGroups: [
      {
        filters: [
          {
            dimension: "page",
            operator: "equals",
            expression: targetUrl,
          },
        ],
      },
    ],
    rowLimit: topN,
    type: "web",
  };

  const url = `${WEBMASTERS_API}/sites/${encodeURIComponent(propertyUrl)}/searchAnalytics/query`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(query),
  });

  if (!res.ok) {
    await suivreRefusGoogle(res, "lecture", accessToken);
    const text = await corpsPourJournal(res);
    console.error(
      `[gsc-client] query failed for ${targetUrl}: ${res.status} ${text.slice(0, 150)}`,
    );
    return null;
  }

  const data = (await res.json()) as { rows?: GscSearchRow[] };
  const rows = data.rows ?? [];

  return rows.map((row) => ({
    keyword: row.keys[0] ?? "",
    position: row.position,
    ctr: row.ctr,
    impressions: row.impressions,
    clicks: row.clicks,
  }));
}

/**
 * Métriques page-level (agrégées, sans dimension) pour une URL sur N jours.
 *
 * Utilisé par le tier-lifecycle (`fetchSearchConsoleCtr`) pour décider
 * promote/demote d'un article selon son CTR/impressions réels GSC. Query sans
 * `dimensions` → Google renvoie une seule ligne agrégée pour la page filtrée.
 *
 * Skip silencieux + return `null` si credentials absents (graceful degrade :
 * le décideur de lifecycle retombe alors sur `no_data` = noop, comportement sûr).
 *
 * @param targetUrl  URL canonique absolue (ex: https://axion-ia.com/fr/blog/abc)
 * @param daysWindow Fenêtre lookback en jours (14 promote / 30 demote)
 */
export async function gscPageMetricsForUrl(
  targetUrl: string,
  daysWindow = 28,
  propriete?: string,
): Promise<{
  ctr: number; // 0-1
  impressions: number;
  clicks: number;
  position: number; // 1.0 = #1 SERP
} | null> {
  const propertyUrl = resoudreSiteUrl(propriete);
  if (!propertyUrl) return null;
  if (!authentificationPrete()) return null;

  let accessToken: string;
  try {
    accessToken = await getAccessToken();
  } catch (err) {
    console.error("[gsc-client] OAuth refresh failed:", err);
    return null;
  }

  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - daysWindow * 86_400_000);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  const query = {
    startDate: fmt(startDate),
    endDate: fmt(endDate),
    // Pas de `dimensions` → agrégat page-level (1 ligne) pour l'URL filtrée.
    dimensionFilterGroups: [
      {
        filters: [{ dimension: "page", operator: "equals", expression: targetUrl }],
      },
    ],
    rowLimit: 1,
    type: "web",
  };

  const url = `${WEBMASTERS_API}/sites/${encodeURIComponent(propertyUrl)}/searchAnalytics/query`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(query),
  });

  if (!res.ok) {
    await suivreRefusGoogle(res, "lecture", accessToken);
    const text = await corpsPourJournal(res);
    console.error(
      `[gsc-client] page metrics failed for ${targetUrl}: ${res.status} ${text.slice(0, 150)}`,
    );
    return null;
  }

  const data = (await res.json()) as { rows?: GscSearchRow[] };
  const row = data.rows?.[0];
  if (!row) {
    // Aucune ligne = page sans impressions sur la fenêtre (pas encore crawlée /
    // zéro trafic). On renvoie des zéros explicites : le décideur traite
    // impressions=0 comme "pas assez de signal" (noop), pas comme une erreur.
    return { ctr: 0, impressions: 0, clicks: 0, position: 0 };
  }
  return {
    ctr: row.ctr,
    impressions: row.impressions,
    clicks: row.clicks,
    position: row.position,
  };
}

/**
 * Test helper — retourne l'access_token courant (cached) sans appel API.
 * Utile pour smoke tests ou debug local.
 */
export function getGscCachedToken(): CachedAccessToken | null {
  return cachedToken;
}

/**
 * Audit indexation 2026-05-18 P1-10 — URL Inspection API.
 *
 * Endpoint : `POST https://searchconsole.googleapis.com/v1/urlInspection/index:inspect`
 * Quota : 2 000 req/jour, 600 req/min (read-only, n'utilise PAS le quota Indexing API).
 *
 * Permet d'auditer l'état Google d'une URL individuelle (canonicalUrl,
 * coverageState, indexingState, lastCrawlTime, mobileUsability) sans CSV
 * export manuel. Outil clé pour observabilité indexation au quotidien.
 *
 * Skip silencieux + return null si credentials absents (V1 graceful degrade).
 *
 * @param inspectedUrl URL canonique à inspecter (ex: https://axion-ia.com/fr/blog/abc)
 * @param languageCode  BCP-47 (ex: "fr-FR"), optional ; aide Google pour rendre la page
 *
 * Doc : <https://developers.google.com/webmaster-tools/v1/urlInspection.index/inspect>
 */
export interface GscUrlInspectionResult {
  readonly inspectionResultLink?: string;
  readonly indexStatusResult?: {
    readonly verdict?: string;
    readonly coverageState?: string;
    readonly robotsTxtState?: string;
    readonly indexingState?: string;
    readonly lastCrawlTime?: string;
    readonly pageFetchState?: string;
    readonly googleCanonical?: string;
    readonly userCanonical?: string;
    readonly sitemap?: ReadonlyArray<string>;
    readonly referringUrls?: ReadonlyArray<string>;
    readonly crawledAs?: string;
  };
  readonly mobileUsabilityResult?: {
    readonly verdict?: string;
    readonly issues?: ReadonlyArray<{ readonly issueType?: string; readonly severity?: string }>;
  };
  readonly richResultsResult?: {
    readonly verdict?: string;
    readonly detectedItems?: ReadonlyArray<{
      readonly richResultType?: string;
      readonly items?: ReadonlyArray<{
        readonly issues?: ReadonlyArray<{ readonly severity?: string }>;
      }>;
    }>;
  };
}

export async function gscInspectUrl(
  inspectedUrl: string,
  languageCode = "fr-FR",
  propriete?: string,
): Promise<GscUrlInspectionResult | null> {
  const propertyUrl = resoudreSiteUrl(propriete);
  if (!propertyUrl) return null;
  if (!authentificationPrete()) return null;

  let accessToken: string;
  try {
    accessToken = await getAccessToken();
  } catch (err) {
    console.error("[gsc-client] OAuth refresh failed:", err);
    return null;
  }

  const res = await fetch("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      inspectionUrl: inspectedUrl,
      siteUrl: propertyUrl,
      languageCode,
    }),
  });

  if (!res.ok) {
    await suivreRefusGoogle(res, "lecture", accessToken);
    const text = await corpsPourJournal(res);
    console.error(
      `[gsc-client] urlInspect failed for ${inspectedUrl}: ${res.status} ${text.slice(0, 200)}`,
    );
    return null;
  }

  const data = (await res.json()) as { inspectionResult?: GscUrlInspectionResult };
  return data.inspectionResult ?? null;
}

// ════════════════════════════════════════════════════════════════════════════
// Pilotage SEO/GEO — P1 : lecture Search Analytics PAR LOT (fonctions nouvelles,
// non branchées). Les fonctions ci-dessus gardent leur signature.
//
// Champs de `searchanalytics.query` utilisés (doc Google, v3 webmasters) :
//   requête : startDate, endDate (YYYY-MM-DD, heure du Pacifique), dimensions[]
//   (date|hour|page|query|country|device|searchAppearance), type (web), dataState
//   (final|all|hourly_all), aggregationType (auto|byPage|byProperty),
//   rowLimit (1..25000), startRow (≥ 0), dimensionFilterGroups.
//   réponse : rows[{keys, clicks, impressions, ctr, position}],
//   responseAggregationType, metadata.first_incomplete_date, metadata.first_incomplete_hour.
// Aucun identifiant ni corps de réponse n'est jamais recopié dans un message.
// ════════════════════════════════════════════════════════════════════════════

export type GscDimension =
  | "date"
  | "hour"
  | "page"
  | "query"
  | "country"
  | "device"
  | "searchAppearance"
  | "brandedClassification";
/** Classement officiel marque / hors marque (dimension et filtre `brandedClassification`, opérateur `equals` seul). */
export type GscClassificationMarque = "BRANDED" | "NON_BRANDED";
/** Types de recherche de l'API Search Analytics (lot 24). `web` reste le défaut partout. */
export const TYPES_RECHERCHE = [
  "web",
  "image",
  "video",
  "discover",
  "googleNews",
  "webMultimodal",
  "news",
] as const;
export type GscTypeRecherche = (typeof TYPES_RECHERCHE)[number];
/** `hourly_all` : données partielles, ventilées par heure (avec la dimension `hour`). */
export type GscDataState = "final" | "all" | "hourly_all";
export type GscAggregationType = "auto" | "byPage" | "byProperty";

export type GscEtat = "ok" | "identifiants_absents" | "refus" | "quota" | "erreur";

/** Périmètre : `GENERATIVE_AI` = fonctions d'IA générative seulement ; `OVERALL` (défaut) les contient. */
export type GscScope = "OVERALL" | "GENERATIVE_AI";

export interface GscSearchAnalyticsParams {
  /** Absent : requête inchangée (tout, IA comprise). */
  readonly scope?: GscScope;
  readonly startDate: string;
  readonly endDate: string;
  readonly dimensions: ReadonlyArray<GscDimension>;
  /** Type de recherche (défaut `web`). Discover et Actualités n'acceptent pas la dimension `query`. */
  readonly type?: GscTypeRecherche;
  /** `byProperty` est incompatible avec la dimension ou le filtre `page` (400 de l'API). */
  readonly aggregationType?: GscAggregationType;
  readonly dataState?: GscDataState;
  readonly startRow?: number;
  /** Taille de page (1..25000, défaut 25000). La pagination avance de cette taille. */
  readonly rowLimit?: number;
  /** Filtre exact sur une page (pour la variante à dates explicites). */
  readonly pageEquals?: string;
  /** Filtre exact sur une requête. Refusé en local avec la dimension ou le filtre `brandedClassification`. */
  readonly requeteEquals?: string;
  /** Filtre `brandedClassification` (`equals` seul). Incompatible avec un filtre de requête. */
  readonly classificationEquals?: GscClassificationMarque;
  /** Filtre exact sur une apparence (`searchAppearance`) : seul moyen de la croiser avec `date`. */
  readonly apparenceEquals?: string;
}

export interface GscLotDeps {
  readonly fetchImpl?: typeof fetch;
  /** Attente en millisecondes (injectable pour les tests). */
  readonly attendre?: (ms: number) => Promise<void>;
  /** Nombre maximal de réessais sur 429 (défaut 3). */
  readonly essaisMax?: number;
  /** Nombre maximal de pages lues (défaut 40, soit 1 M de lignes). */
  readonly pagesMax?: number;
  readonly maintenant?: () => Date;
  /** P-gsc-12 : autre propriété (défaut : `GSC_PROPERTY_URL`). */
  readonly propriete?: string;
}

export interface GscLotResultat {
  readonly etat: GscEtat;
  readonly rows: ReadonlyArray<GscSearchRow>;
  /** true seulement si la dernière page lue était incomplète (fin naturelle des données). */
  readonly complet: boolean;
  readonly premierJourIncomplet?: string;
  /** `hourly_all` groupé par `hour` seulement : première heure encore partielle. */
  readonly premiereHeureIncomplete?: string;
  /** Code HTTP d'une réponse d'erreur, rendu seulement quand `scope` est demandé. */
  readonly statut?: number;
  /** Message sûr : jamais d'identifiant, jamais de corps de réponse. */
  readonly message?: string;
}

const GSC_LIGNES_MAX = 25_000;
const REGEX_DATE = /^\d{4}-\d{2}-\d{2}$/;
const RAISONS_QUOTA = new Set([
  "quotaExceeded",
  "rateLimitExceeded",
  "userRateLimitExceeded",
  "dailyLimitExceeded",
  "RESOURCE_EXHAUSTED",
]);
const ATTENTE_RETRY_AFTER_MAX_MS = 60_000;

const attendreParDefaut = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

function identifiantsPresents(propriete?: string): boolean {
  return Boolean(resoudreSiteUrl(propriete) && authentificationPrete());
}

function entierOuDefaut(v: number | undefined, defaut: number, min: number, max: number): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return defaut;
  return Math.min(Math.max(Math.floor(v), min), max);
}

function dateValide(d: string): boolean {
  if (!REGEX_DATE.test(d)) return false;
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}

function delaiRetryAfter(valeur: string | null): number | null {
  if (!valeur) return null;
  const s = Number(valeur);
  if (!Number.isFinite(s) || s < 0) return null;
  return Math.min(Math.round(s * 1000), ATTENTE_RETRY_AFTER_MAX_MS);
}

async function raisonsErreurGoogle(res: Response): Promise<ReadonlyArray<string>> {
  try {
    const data = (await res.json()) as {
      error?: { status?: string; errors?: ReadonlyArray<{ reason?: string }> };
    };
    const raisons = (data.error?.errors ?? []).map((e) => e.reason ?? "");
    if (data.error?.status) raisons.push(data.error.status);
    return raisons;
  } catch {
    return [];
  }
}

function resultatVide(etat: GscEtat, message: string): GscLotResultat {
  return { etat, rows: [], complet: false, message };
}

/**
 * Lit Search Analytics avec pagination (`startRow`), réessai sur 429 et arrêt
 * propre sur quota. Ne lève jamais ; ne rend jamais `null`. En cas d'échec en
 * cours de pagination, les lignes déjà lues sont rendues avec `complet: false`.
 */
export async function gscSearchAnalytics(
  params: GscSearchAnalyticsParams,
  deps: GscLotDeps = {},
): Promise<GscLotResultat> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const attendre = deps.attendre ?? attendreParDefaut;
  const essaisMax = entierOuDefaut(deps.essaisMax, 3, 0, 10);
  const pagesMax = entierOuDefaut(deps.pagesMax, 40, 1, 400);

  if (
    !dateValide(params.startDate) ||
    !dateValide(params.endDate) ||
    params.startDate > params.endDate
  ) {
    return resultatVide("erreur", "Période invalide (dates au format AAAA-MM-JJ, début ≤ fin).");
  }
  const taillePage = entierOuDefaut(params.rowLimit, GSC_LIGNES_MAX, 1, GSC_LIGNES_MAX);
  let startRow = entierOuDefaut(params.startRow, 0, 0, Number.MAX_SAFE_INTEGER);
  const type = params.type ?? "web";
  if (!(TYPES_RECHERCHE as ReadonlyArray<string>).includes(type)) {
    return resultatVide("erreur", "Type de recherche inconnu.");
  }
  if (params.pageEquals !== undefined && params.pageEquals.trim() === "") {
    return resultatVide("erreur", "Filtre de page vide refusé.");
  }

  const avecClassification =
    params.dimensions.includes("brandedClassification") ||
    params.classificationEquals !== undefined;
  if (avecClassification && params.requeteEquals !== undefined) {
    return resultatVide(
      "erreur",
      "brandedClassification n'est pas combinable avec un filtre de requête (refus local).",
    );
  }
  if (
    params.classificationEquals !== undefined &&
    params.classificationEquals !== "BRANDED" &&
    params.classificationEquals !== "NON_BRANDED"
  ) {
    return resultatVide("erreur", "Valeur brandedClassification inconnue.");
  }

  if (!identifiantsPresents(deps.propriete)) {
    return resultatVide(
      "identifiants_absents",
      compteServiceActif()
        ? "Compte de service Google allumé, mais clé (GSC_SA_JSON) ou propriété absente ou invalide."
        : "Identifiants Search Console absents.",
    );
  }
  const propertyUrl = resoudreSiteUrl(deps.propriete) as string;

  let accessToken: string;
  try {
    accessToken = await getAccessToken(fetchImpl);
  } catch (err) {
    if (err instanceof CompteServiceError) {
      const refus = err.statut === 400 || err.statut === 401 || err.statut === 403;
      return resultatVide(refus ? "refus" : "erreur", err.message);
    }
    const status = err instanceof GscOauthError ? err.status : null;
    if (status === 400 || status === 401 || status === 403) {
      return resultatVide("refus", "Jeton OAuth refusé par Google.");
    }
    return resultatVide("erreur", "Échec du rafraîchissement du jeton OAuth.");
  }

  const url = `${WEBMASTERS_API}/sites/${encodeURIComponent(propertyUrl)}/searchAnalytics/query`;
  const rows: GscSearchRow[] = [];
  let premierJourIncomplet: string | undefined;
  let premiereHeureIncomplete: string | undefined;

  const echec = (etat: GscEtat, message: string): GscLotResultat => ({
    etat,
    rows,
    complet: false,
    message,
    ...(premierJourIncomplet ? { premierJourIncomplet } : {}),
  });

  for (let page = 0; page < pagesMax; page++) {
    const corps: Record<string, unknown> = {
      startDate: params.startDate,
      endDate: params.endDate,
      dimensions: params.dimensions,
      type,
      rowLimit: taillePage,
      startRow,
    };
    if (params.aggregationType) corps["aggregationType"] = params.aggregationType;
    if (params.dataState) corps["dataState"] = params.dataState;
    if (params.scope) corps["scope"] = params.scope;
    const filtres: Array<{ dimension: string; operator: "equals"; expression: string }> = [];
    if (params.pageEquals !== undefined) {
      filtres.push({ dimension: "page", operator: "equals", expression: params.pageEquals });
    }
    if (params.requeteEquals !== undefined) {
      filtres.push({ dimension: "query", operator: "equals", expression: params.requeteEquals });
    }
    if (params.classificationEquals !== undefined) {
      filtres.push({
        dimension: "brandedClassification",
        operator: "equals",
        expression: params.classificationEquals,
      });
    }
    if (params.apparenceEquals !== undefined) {
      filtres.push({
        dimension: "searchAppearance",
        operator: "equals",
        expression: params.apparenceEquals,
      });
    }
    if (filtres.length > 0) corps["dimensionFilterGroups"] = [{ filters: filtres }];

    let essai = 0;
    let res: Response;
    for (;;) {
      if (appelsGscReportes()) {
        return echec("quota", "Reporté : 3 refus 429 de Search Console en 10 minutes.");
      }
      try {
        res = await fetchImpl(url, {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
          body: JSON.stringify(corps),
        });
      } catch {
        return echec("erreur", "Appel Search Console impossible (réseau).");
      }
      noterAppelGsc(res.status);
      if (res.status !== 429) break;
      await res.body?.cancel().catch(() => undefined);
      if (essai >= essaisMax) return echec("quota", "Search Console limite le débit (429).");
      const delai = delaiRetryAfter(res.headers.get("retry-after")) ?? 1000 * 2 ** essai;
      await attendre(delai);
      essai++;
    }

    if (!res.ok) {
      await suivreRefusGoogle(res, "lecture", accessToken);
      if (res.status === 403) {
        const raisons = await raisonsErreurGoogle(res);
        if (raisons.some((r) => RAISONS_QUOTA.has(r))) {
          return echec("quota", "Quota Search Console atteint (quotaExceeded).");
        }
        return echec("refus", "Accès Search Console refusé (403).");
      }
      if (res.status === 401) {
        cachedToken = null; // jeton révoqué : ne pas le garder 55 min
        return echec("refus", "Accès Search Console refusé (401).");
      }
      const r = echec("erreur", `Search Console a répondu ${res.status}.`);
      return params.scope ? { ...r, statut: res.status } : r;
    }

    let data: {
      rows?: unknown;
      metadata?: { first_incomplete_date?: string; first_incomplete_hour?: string };
    } | null;
    try {
      data = (await res.json()) as typeof data;
    } catch {
      return echec("erreur", "Réponse Search Console illisible.");
    }
    if (!data || typeof data !== "object") {
      return echec("erreur", "Réponse Search Console illisible.");
    }
    if (data.rows !== undefined && !Array.isArray(data.rows)) {
      return echec("erreur", "Réponse Search Console inattendue.");
    }
    if (typeof data.metadata?.first_incomplete_date === "string") {
      premierJourIncomplet = data.metadata.first_incomplete_date;
    }
    if (typeof data.metadata?.first_incomplete_hour === "string") {
      premiereHeureIncomplete = data.metadata.first_incomplete_hour;
    }
    const lot = (data.rows ?? []) as GscSearchRow[];
    rows.push(...lot);
    if (lot.length < taillePage) {
      return {
        etat: "ok",
        rows,
        complet: true,
        ...(premierJourIncomplet ? { premierJourIncomplet } : {}),
        ...(premiereHeureIncomplete ? { premiereHeureIncomplete } : {}),
      };
    }
    startRow += lot.length;
  }
  return {
    etat: "ok",
    rows,
    complet: false,
    message: "Nombre maximal de pages atteint.",
    ...(premierJourIncomplet ? { premierJourIncomplet } : {}),
  };
}

const FENETRE_DERNIER_JOUR_FINAL_JOURS = 14;

/**
 * Dernier jour AVEC DONNÉES pour lequel `dataState: "final"` rend des lignes (un site à très faible trafic peut reculer). Dates en UTC ; la fenêtre de 14 jours absorbe l'écart avec l'heure du Pacifique de Google. Détecté, jamais
 * codé en dur à J-3. `jour` vaut `null` s'il n'y a aucune donnée finale (ou si
 * l'état n'est pas « ok » : lire `etat` d'abord).
 */
export async function gscDernierJourFinal(
  deps: GscLotDeps = {},
): Promise<{ etat: GscEtat; jour: string | null }> {
  const fin = (deps.maintenant ?? (() => new Date()))();
  const debut = new Date(fin.getTime() - FENETRE_DERNIER_JOUR_FINAL_JOURS * 86_400_000);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const r = await gscSearchAnalytics(
    {
      startDate: fmt(debut),
      endDate: fmt(fin),
      dimensions: ["date"],
      dataState: "final",
      rowLimit: 100,
    },
    deps,
  );
  if (r.etat !== "ok") return { etat: r.etat, jour: null };
  const jours = r.rows
    .map((l) => (Array.isArray(l?.keys) ? l.keys[0] : undefined))
    .filter((k): k is string => !!k && REGEX_DATE.test(k));
  jours.sort();
  return { etat: "ok", jour: jours.length > 0 ? (jours[jours.length - 1] as string) : null };
}

/**
 * Sonde de santé : un appel minimal. Rend toujours un état, **jamais `null`** ;
 * ne lève jamais ; ne contient aucun identifiant.
 */
export async function gscSonde(deps: GscLotDeps = {}): Promise<{ etat: GscEtat }> {
  try {
    const fin = (deps.maintenant ?? (() => new Date()))();
    const debut = new Date(fin.getTime() - 7 * 86_400_000);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    const r = await gscSearchAnalytics(
      {
        startDate: fmt(debut),
        endDate: fmt(fin),
        dimensions: ["date"],
        dataState: "final",
        rowLimit: 1,
      },
      { ...deps, essaisMax: 0, pagesMax: 1 },
    );
    return { etat: r.etat };
  } catch {
    return { etat: "erreur" };
  }
}

/**
 * Variante de `gscPageMetricsForUrl` à **dates explicites** (fenêtres avant/après
 * d'une modification). Même forme de retour ; `null` si l'API échoue ou si les
 * identifiants manquent (jamais 0 par erreur). Page sans ligne = zéros explicites.
 */
export async function gscPageMetricsForUrlDates(
  targetUrl: string,
  startDate: string,
  endDate: string,
  deps: GscLotDeps = {},
): Promise<{ ctr: number; impressions: number; clicks: number; position: number } | null> {
  const r = await gscSearchAnalytics(
    {
      startDate,
      endDate,
      dimensions: [],
      dataState: "final",
      rowLimit: 1,
      pageEquals: targetUrl,
    },
    { ...deps, pagesMax: 1 },
  );
  if (r.etat !== "ok") return null;
  const row = r.rows[0];
  if (!row) return { ctr: 0, impressions: 0, clicks: 0, position: 0 };
  const valeurs = [row.ctr, row.impressions, row.clicks, row.position];
  if (!valeurs.every((v) => typeof v === "number" && Number.isFinite(v))) return null;
  return { ctr: row.ctr, impressions: row.impressions, clicks: row.clicks, position: row.position };
}

// ════════════════════════════════════════════════════════════════════════════
// Pilotage SEO/GEO — P5 : inspection d'URL avec ÉTAT (fonction nouvelle ; `gscInspectUrl`
// garde sa signature). Distingue quota, identifiants absents et erreur, ce que `null` ne dit pas.
// Aucun identifiant ni corps de réponse n'est jamais recopié dans un message.
// ════════════════════════════════════════════════════════════════════════════

export type GscInspectionEtat = "ok" | "quota" | "identifiants_absents" | "erreur";

export interface GscInspectionDetail {
  readonly etat: GscInspectionEtat;
  readonly resultat?: GscUrlInspectionResult;
  /** Erreur de Google ou du réseau (5xx, délai dépassé, jeton) : la page n'y est pour rien, à réessayer. */
  readonly passager?: true;
  /** Attente demandée par Google (`Retry-After`), en millisecondes. */
  readonly attendreMs?: number;
}

/** `Retry-After` en secondes ou en date ; absent ou illisible = rien. */
function attenteDemandee(res: Response): { attendreMs?: number } {
  const brut = res.headers?.get("retry-after");
  if (!brut) return {};
  const ms = /^\d+$/.test(brut) ? Number(brut) * 1_000 : Date.parse(brut) - Date.now();
  return Number.isFinite(ms) && ms > 0 ? { attendreMs: ms } : {};
}

export async function gscInspecterUrlDetaille(
  url: string,
  deps: Pick<GscLotDeps, "fetchImpl" | "propriete"> = {},
): Promise<GscInspectionDetail> {
  if (!identifiantsPresents(deps.propriete)) return { etat: "identifiants_absents" };
  const fetchImpl = deps.fetchImpl ?? fetch;
  // Une seule échéance pour le jeton, l'appel et la lecture de la réponse.
  const echeance = AbortSignal.timeout(DELAI_APPEL_GOOGLE_MS);
  let accessToken: string;
  try {
    accessToken = await avantEcheance(getAccessToken(fetchImpl), echeance);
  } catch {
    return { etat: "erreur", passager: true };
  }
  let res: Response;
  try {
    res = await fetchImpl("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        inspectionUrl: url,
        siteUrl: resoudreSiteUrl(deps.propriete),
        languageCode: "fr-FR",
      }),
      signal: echeance,
    });
  } catch {
    return { etat: "erreur", passager: true };
  }
  if (res.status === 429) return { etat: "quota", ...attenteDemandee(res) };
  if (!res.ok) {
    await suivreRefusGoogle(res, "lecture", accessToken);
    if (res.status === 403) {
      const raisons = await raisonsErreurGoogle(res);
      if (raisons.some((r) => RAISONS_QUOTA.has(r))) return { etat: "quota" };
    }
    if (res.status >= 500) return { etat: "erreur", passager: true, ...attenteDemandee(res) };
    return { etat: "erreur" };
  }
  try {
    const data = (await res.json()) as { inspectionResult?: GscUrlInspectionResult };
    return data.inspectionResult
      ? { etat: "ok", resultat: data.inspectionResult }
      : { etat: "erreur" };
  } catch {
    // Réponse coupée en route.
    return { etat: "erreur", passager: true };
  }
}

// ════════════════════════════════════════════════════════════════════════════
// Soumission d'un sitemap (sitemaps.submit) — étape « indexation rapide »
// ════════════════════════════════════════════════════════════════════════════
// PUT webmasters/v3/sites/{site}/sitemaps/{feedpath}. Exige la portée
// `https://www.googleapis.com/auth/webmasters` (écriture) : avec la seule
// portée `webmasters.readonly`, Google répond 403 → `portee_insuffisante`.

export type GscSoumissionSitemapEtat =
  "ok" | "identifiants_absents" | "portee_insuffisante" | "quota" | "erreur";

export async function gscSoumettreSitemap(
  urlSitemap: string,
  deps: Pick<GscLotDeps, "fetchImpl" | "propriete"> = {},
): Promise<{ etat: GscSoumissionSitemapEtat }> {
  if (!identifiantsPresents(deps.propriete)) return { etat: "identifiants_absents" };
  if (compteServiceActif()) {
    signalerEcritureRefusee();
    return { etat: "portee_insuffisante" };
  }
  const fetchImpl = deps.fetchImpl ?? fetch;
  let accessToken: string;
  try {
    accessToken = await getAccessToken(fetchImpl);
  } catch {
    return { etat: "erreur" };
  }
  const site = resoudreSiteUrl(deps.propriete) as string;
  let res: Response;
  try {
    res = await fetchImpl(
      `${WEBMASTERS_API}/sites/${encodeURIComponent(site)}/sitemaps/${encodeURIComponent(urlSitemap)}`,
      { method: "PUT", headers: { Authorization: `Bearer ${accessToken}`, "Content-Length": "0" } },
    );
  } catch {
    return { etat: "erreur" };
  }
  if (res.ok) return { etat: "ok" };
  if (res.status === 429) return { etat: "quota" };
  if (res.status === 403) {
    const raisons = await raisonsErreurGoogle(res);
    if (raisons.some((r) => RAISONS_QUOTA.has(r))) return { etat: "quota" };
    return { etat: "portee_insuffisante" };
  }
  return { etat: "erreur" };
}

// ════════════════════════════════════════════════════════════════════════════
// Lecture des sitemaps (sitemaps.list / sitemaps.get) — lot 10, LECTURE SEULE
// ════════════════════════════════════════════════════════════════════════════
// GET webmasters/v3/sites/{site}/sitemaps[/{feedpath}] : la portée `webmasters.readonly` suffit.
// Google rend les compteurs en CHAÎNES ; une valeur absente ou illisible reste `null` (jamais 0).

export interface GscSitemapContenu {
  readonly type: string;
  readonly soumises: number | null;
}

export interface GscSitemap {
  readonly chemin: string;
  readonly erreurs: number | null;
  readonly avertissements: number | null;
  readonly enAttente: boolean;
  readonly estIndex: boolean;
  readonly derniereLecture: string | null;
  readonly contenus: GscSitemapContenu[];
}

export type GscSitemapsEtat = "ok" | "identifiants_absents" | "quota" | "erreur";

function entierOuNull(v: unknown): number | null {
  const n = typeof v === "string" || typeof v === "number" ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function normaliserSitemap(brut: unknown): GscSitemap | null {
  const b = brut as {
    path?: unknown;
    errors?: unknown;
    warnings?: unknown;
    isPending?: unknown;
    isSitemapsIndex?: unknown;
    lastDownloaded?: unknown;
    contents?: ReadonlyArray<{ type?: unknown; submitted?: unknown }>;
  } | null;
  if (!b || typeof b.path !== "string") return null;
  return {
    chemin: b.path.slice(0, 500),
    erreurs: entierOuNull(b.errors),
    avertissements: entierOuNull(b.warnings),
    enAttente: b.isPending === true,
    estIndex: b.isSitemapsIndex === true,
    derniereLecture: typeof b.lastDownloaded === "string" ? b.lastDownloaded : null,
    contenus: (b.contents ?? []).map((c) => ({
      type: typeof c.type === "string" ? c.type.slice(0, 40) : "inconnu",
      soumises: entierOuNull(c.submitted),
    })),
  };
}

async function lireSitemapsApi(
  feedpath: string | null,
  deps: Pick<GscLotDeps, "fetchImpl" | "propriete">,
): Promise<{ etat: GscSitemapsEtat; brut?: unknown }> {
  if (!identifiantsPresents(deps.propriete)) return { etat: "identifiants_absents" };
  const fetchImpl = deps.fetchImpl ?? fetch;
  let accessToken: string;
  try {
    accessToken = await getAccessToken(fetchImpl);
  } catch {
    return { etat: "erreur" };
  }
  const site = resoudreSiteUrl(deps.propriete) as string;
  const base = `${WEBMASTERS_API}/sites/${encodeURIComponent(site)}/sitemaps`;
  let res: Response;
  try {
    res = await fetchImpl(feedpath ? `${base}/${encodeURIComponent(feedpath)}` : base, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch {
    return { etat: "erreur" };
  }
  if (res.status === 429) return { etat: "quota" };
  if (!res.ok) {
    await suivreRefusGoogle(res, "lecture", accessToken);
    if (res.status === 403) {
      const raisons = await raisonsErreurGoogle(res);
      if (raisons.some((r) => RAISONS_QUOTA.has(r))) return { etat: "quota" };
    }
    return { etat: "erreur" };
  }
  try {
    return { etat: "ok", brut: await res.json() };
  } catch {
    return { etat: "erreur" };
  }
}

export async function gscListerSitemaps(
  deps: Pick<GscLotDeps, "fetchImpl" | "propriete"> = {},
): Promise<{ etat: GscSitemapsEtat; sitemaps?: GscSitemap[] }> {
  const r = await lireSitemapsApi(null, deps);
  if (r.etat !== "ok") return { etat: r.etat };
  const liste = (r.brut as { sitemap?: unknown[] } | null)?.sitemap ?? [];
  return {
    etat: "ok",
    sitemaps: liste.map(normaliserSitemap).filter((x): x is GscSitemap => x !== null),
  };
}

export async function gscLireSitemap(
  chemin: string,
  deps: Pick<GscLotDeps, "fetchImpl" | "propriete"> = {},
): Promise<{ etat: GscSitemapsEtat; sitemap?: GscSitemap }> {
  const r = await lireSitemapsApi(chemin, deps);
  if (r.etat !== "ok") return { etat: r.etat };
  const s = normaliserSitemap(r.brut);
  return s ? { etat: "ok", sitemap: s } : { etat: "erreur" };
}

export interface GscPropriete {
  readonly url: string;
  readonly niveau: string;
}

/**
 * Liste des propriétés visibles par le compte (`GET sites`), LECTURE SEULE : aucun ajout, aucune
 * suppression. Ne garde que l'adresse et le niveau d'accès. Jamais de liste vide à la place d'un échec.
 */
export async function gscListerProprietes(
  deps: Pick<GscLotDeps, "fetchImpl"> = {},
): Promise<{ etat: GscSitemapsEtat; proprietes?: GscPropriete[] }> {
  if (!identifiantsPresents()) return { etat: "identifiants_absents" };
  const fetchImpl = deps.fetchImpl ?? fetch;
  let accessToken: string;
  try {
    accessToken = await getAccessToken(fetchImpl);
  } catch {
    return { etat: "erreur" };
  }
  let res: Response;
  try {
    res = await fetchImpl(`${WEBMASTERS_API}/sites`, {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch {
    return { etat: "erreur" };
  }
  if (res.status === 429) return { etat: "quota" };
  if (!res.ok) {
    await suivreRefusGoogle(res, "lecture", accessToken);
    return { etat: "erreur" };
  }
  let brut: { siteEntry?: unknown } | null;
  try {
    brut = (await res.json()) as typeof brut;
  } catch {
    return { etat: "erreur" };
  }
  const liste = Array.isArray(brut?.siteEntry) ? (brut.siteEntry as unknown[]) : [];
  const proprietes: GscPropriete[] = [];
  for (const e of liste) {
    const o = e as { siteUrl?: unknown; permissionLevel?: unknown } | null;
    if (!o || typeof o.siteUrl !== "string") continue;
    proprietes.push({
      url: o.siteUrl.slice(0, 300),
      niveau: typeof o.permissionLevel === "string" ? o.permissionLevel.slice(0, 40) : "inconnu",
    });
  }
  return { etat: "ok", proprietes };
}
