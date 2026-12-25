/**
 * Bing Webmaster Tools API client — audit indexation 2026-05-18 P2-30.
 *
 * Spec : <https://www.bing.com/webmasters/url-submission-api>
 *
 * Permet (read-only) :
 *   - Quota : Get remaining URL submission quota
 *   - GetUrlInfo : statut indexation d'une URL spécifique
 *   - GetCrawlStats : pages crawled / discovered / errors par fenêtre
 *
 * Et (mutating, NON utilisé V1 par doctrine — IndexNow couvre déjà Bing) :
 *   - SubmitUrl : soumettre 1 URL pour indexation
 *   - SubmitUrlBatch : batch jusqu'à 500 URLs/jour
 *
 * V1 = read-only audit. Pas de soumission manuelle (IndexNow universal
 * couvre Bing automatiquement, cf. audit AGENT-03 §3.7).
 *
 * Env var requise :
 *   - BING_WMT_API_KEY (obtenir via https://www.bing.com/webmasters → API access)
 *
 * Skip silencieux si BING_WMT_API_KEY absent (V1 graceful degrade, cohérent
 * `gsc-client.ts`).
 */

import { capturerMessage } from "@/lib/observability/sentry-capture";
import { cleBingRefusee } from "@/lib/seo/bing-wmt-quota";

const BING_WMT_API = "https://ssl.bing.com/webmaster/api.svc/json";
const DEFAULT_SITE_URL = "https://axion-ia.com";

/** Jamais l'objet d'erreur entier : l'URL d'appel porte la clé. Le nom seul est journalisé. */
function errName(err: unknown): string {
  return err instanceof Error ? err.name : "erreur";
}

/** Un champ absent ou non numérique de la réponse rend `null`, jamais 0. */
export interface BingWmtCrawlStats {
  readonly date: Date;
  readonly pagesCrawled: number | null;
  readonly pagesDiscovered: number | null;
  readonly crawlErrors: number | null;
  readonly inIndex: number | null;
}

/**
 * Forme de `UrlInfo` selon la documentation Microsoft : HttpStatus, LastCrawledDate, DiscoveryDate,
 * DocumentSize, AnchorCount, IsPage. Il n'y a PAS de champ « indexée » : on sait seulement si Bing
 * a exploré la page (date d'exploration valide et non vide).
 */
export interface BingWmtUrlInfo {
  readonly url: string;
  readonly explored: boolean;
  readonly httpStatus: number | null;
  readonly anchorCount?: number;
  readonly documentSize?: number;
  readonly lastCrawled?: Date;
}

export interface BingWmtQuota {
  readonly dailyQuota: number | null;
  readonly monthlyQuota: number | null;
}

const DELAI_MS = 15_000;

/** Nombre fini ou `null` : un champ manquant n'est jamais un zéro. */
const nombreOuNull = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

/** Date de l'API Bing (`/Date(ms)/`, fuseau facultatif) ; `null` si absente, vide ou invalide. */
function dateOuNull(v: unknown): Date | null {
  const m = typeof v === "string" ? /^\/Date\((-?\d{1,15})(?:[+-]\d{4})?\)\/$/.exec(v) : null;
  if (!m?.[1]) return null;
  const ms = Number(m[1]);
  // Bing renvoie DateTime.MinValue (`/Date(-62135568000000-0800)/`) pour « jamais exploré ».
  if (ms <= 0) return null;
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Lit les stats de crawl Bing. Aucune troncature : l'ordre de la réponse n'est pas garanti, le
 * relevé cherche lui-même la date la plus récente.
 * Endpoint : `GetCrawlStats?apikey=X&siteUrl=Y`
 *
 * Skip + null si BING_WMT_API_KEY absent.
 */
export async function bingWmtGetCrawlStats(): Promise<ReadonlyArray<BingWmtCrawlStats> | null> {
  const apiKey = process.env["BING_WMT_API_KEY"];
  if (!apiKey) return null;

  const siteUrl = process.env["NEXT_PUBLIC_SITE_URL"] ?? DEFAULT_SITE_URL;
  const url = `${BING_WMT_API}/GetCrawlStats?apikey=${encodeURIComponent(apiKey)}&siteUrl=${encodeURIComponent(siteUrl)}`;

  try {
    const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(DELAI_MS) });
    if (!res.ok) {
      console.error(`[bing-wmt-client] GetCrawlStats ${res.status}`);
      capturerMessage(`Bing WMT GetCrawlStats ${res.status}`, {
        level: "warning",
        tags: { component: "bing-wmt-client", endpoint: "GetCrawlStats" },
      });
      return null;
    }
    const data = (await res.json()) as { d?: Array<Record<string, unknown>> };
    const rows = Array.isArray(data.d) ? data.d : [];
    return rows.flatMap((r): BingWmtCrawlStats[] => {
      const date = dateOuNull(r.Date);
      if (!date) return [];
      return [
        {
          date,
          pagesCrawled: nombreOuNull(r.CrawledPages),
          pagesDiscovered: nombreOuNull(r.DiscoveredPages),
          crawlErrors: nombreOuNull(r.CrawlErrors),
          inIndex: nombreOuNull(r.InIndex),
        },
      ];
    });
  } catch (err) {
    console.error(`[bing-wmt-client] GetCrawlStats error: ${errName(err)}`);
    return null;
  }
}

/**
 * Lit l'info d'indexation d'une URL spécifique.
 * Endpoint : `GetUrlInfo?apikey=X&siteUrl=Y&url=Z`
 *
 * Skip + null si BING_WMT_API_KEY absent.
 */
export async function bingWmtGetUrlInfo(targetUrl: string): Promise<BingWmtUrlInfo | null> {
  const apiKey = process.env["BING_WMT_API_KEY"];
  if (!apiKey) return null;

  const siteUrl = process.env["NEXT_PUBLIC_SITE_URL"] ?? DEFAULT_SITE_URL;
  const url = `${BING_WMT_API}/GetUrlInfo?apikey=${encodeURIComponent(apiKey)}&siteUrl=${encodeURIComponent(siteUrl)}&url=${encodeURIComponent(targetUrl)}`;

  try {
    const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(DELAI_MS) });
    if (!res.ok) {
      // Ni l'URL de la page ni celle d'appel (elle porte la clé) : statut seulement.
      console.error(`[bing-wmt-client] GetUrlInfo ${res.status}`);
      return null;
    }
    const data = (await res.json()) as { d?: Record<string, unknown> };
    const d = data.d;
    if (typeof d !== "object" || d === null) return null;
    const derniere = dateOuNull(d.LastCrawledDate);
    const taille = nombreOuNull(d.DocumentSize);
    const ancres = nombreOuNull(d.AnchorCount);
    return {
      url: targetUrl,
      explored: derniere !== null,
      httpStatus: nombreOuNull(d.HttpStatus),
      ...(ancres !== null ? { anchorCount: ancres } : {}),
      ...(taille !== null ? { documentSize: taille } : {}),
      ...(derniere ? { lastCrawled: derniere } : {}),
    };
  } catch (err) {
    console.error(`[bing-wmt-client] GetUrlInfo error: ${errName(err)}`);
    return null;
  }
}

/**
 * Lit le quota URL submission restant (daily + monthly).
 * Endpoint : `GetUrlSubmissionQuota?apikey=X&siteUrl=Y`
 *
 * Utile pour vérifier que IndexNow universal n'a pas consommé tout le quota
 * (Bing partage le pool entre IndexNow et URL Submission API).
 */
export async function bingWmtGetQuota(): Promise<BingWmtQuota | null> {
  const apiKey = process.env["BING_WMT_API_KEY"];
  if (!apiKey) return null;

  const siteUrl = process.env["NEXT_PUBLIC_SITE_URL"] ?? DEFAULT_SITE_URL;
  const url = `${BING_WMT_API}/GetUrlSubmissionQuota?apikey=${encodeURIComponent(apiKey)}&siteUrl=${encodeURIComponent(siteUrl)}`;

  try {
    const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(DELAI_MS) });
    if (!res.ok) {
      // Statut seulement : l'URL d'appel porte la clé.
      console.error(`[bing-wmt-client] GetUrlSubmissionQuota ${res.status}`);
      return null;
    }
    const data = (await res.json()) as { d?: Record<string, unknown> };
    const d = data.d;
    if (typeof d !== "object" || d === null) return null;
    return {
      dailyQuota: nombreOuNull(d.DailyQuota),
      monthlyQuota: nombreOuNull(d.MonthlyQuota),
    };
  } catch (err) {
    console.error(`[bing-wmt-client] GetUrlSubmissionQuota error: ${errName(err)}`);
    return null;
  }
}

/** True si BING_WMT_API_KEY env var est set. */
export function isBingWmtReady(): boolean {
  return Boolean(process.env["BING_WMT_API_KEY"]);
}

// ─── P17 : lectures par page et par requête ──────────────────────────────────
// Noms des méthodes : `GetPageStats` et `GetQueryStats` (API JSON Bing Webmaster, méthodes
// GetPageStats / GetQueryStats de l'interface IWebmasterApi). La documentation officielle de
// Microsoft n'a pas pu être relue depuis cet environnement : noms et champs de réponse
// (`Query`, `Date` au format `/Date(ms)/`, `Clicks`, `Impressions`, `AvgImpressionPosition`)
// à confirmer au premier relevé réel.

export interface BingWmtStatLigne {
  /** Pour `GetPageStats`, l'URL de la page ; pour `GetQueryStats`, la requête. */
  readonly cle: string;
  readonly date: Date;
  readonly clics: number;
  readonly impressions: number;
  readonly position: number;
}

async function lireStats(
  methode: "GetPageStats" | "GetQueryStats",
): Promise<ReadonlyArray<BingWmtStatLigne> | null> {
  const apiKey = process.env["BING_WMT_API_KEY"];
  if (!apiKey) return null;
  const siteUrl = process.env["NEXT_PUBLIC_SITE_URL"] ?? DEFAULT_SITE_URL;
  const url = `${BING_WMT_API}/${methode}?apikey=${encodeURIComponent(apiKey)}&siteUrl=${encodeURIComponent(siteUrl)}`;
  try {
    const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(DELAI_MS) });
    if (!res.ok) {
      console.error(`[bing-wmt-client] ${methode} ${res.status}`);
      return null;
    }
    const data = (await res.json()) as { d?: Array<Record<string, unknown>> };
    const out: BingWmtStatLigne[] = [];
    for (const r of data.d ?? []) {
      const m =
        typeof r["Date"] === "string"
          ? /^\/Date\((-?\d{1,15})(?:[+-]\d{4})?\)\/$/.exec(r["Date"])
          : null;
      if (!m?.[1] || typeof r["Query"] !== "string") continue;
      const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
      out.push({
        cle: r["Query"],
        date: new Date(Number(m[1])),
        clics: num(r["Clicks"]),
        impressions: num(r["Impressions"]),
        position: num(r["AvgImpressionPosition"]),
      });
    }
    return out;
  } catch (err) {
    console.error(`[bing-wmt-client] ${methode} error: ${errName(err)}`);
    return null;
  }
}

/** Stats par page (une ligne par page et par jour). `null` si clé absente ou API en échec. */
export function bingWmtGetPageStats() {
  return lireStats("GetPageStats");
}

/** Stats par requête (une ligne par requête et par jour). `null` si clé absente ou API en échec. */
export function bingWmtGetQueryStats() {
  return lireStats("GetQueryStats");
}

// ─── Lot 21 : liens ENTRANTS par page ────────────────────────────────────────
// Méthode `GetLinkCounts` (paginée par `page`, 0 = première). Comme pour P17, la documentation
// officielle n'a pas pu être relue d'ici : noms et champs (`Links`/`Details` → `Url`, `Count`,
// `TotalPages`) à confirmer au premier relevé réel ; toute forme inattendue rend `null`.

export interface BingWmtLienEntrant {
  /** URL de la page du site qui reçoit les liens. */
  readonly url: string;
  /** Nombre de liens entrants. */
  readonly liens: number;
}

const PAGES_LIENS_MAX = 5;

/** Liens entrants par page (bornés à 5 pages de réponse). `null` si clé absente, erreur ou forme inconnue. */
export async function bingWmtGetLinkCounts(): Promise<ReadonlyArray<BingWmtLienEntrant> | null> {
  const apiKey = process.env["BING_WMT_API_KEY"];
  if (!apiKey) return null;
  const siteUrl = process.env["NEXT_PUBLIC_SITE_URL"] ?? DEFAULT_SITE_URL;
  const out: BingWmtLienEntrant[] = [];
  try {
    for (let page = 0; page < PAGES_LIENS_MAX; page++) {
      const url = `${BING_WMT_API}/GetLinkCounts?apikey=${encodeURIComponent(apiKey)}&siteUrl=${encodeURIComponent(siteUrl)}&page=${page}`;
      const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(15_000) });
      if (!res.ok) {
        console.error(`[bing-wmt-client] GetLinkCounts ${res.status}`);
        return null;
      }
      const data = (await res.json()) as { d?: Record<string, unknown> };
      const d = data.d;
      const lignes = d && (Array.isArray(d["Links"]) ? d["Links"] : d["Details"]);
      if (!Array.isArray(lignes)) return null;
      for (const l of lignes as Array<Record<string, unknown>>) {
        if (typeof l["Url"] === "string" && typeof l["Count"] === "number") {
          out.push({ url: l["Url"], liens: l["Count"] });
        }
      }
      const total = typeof d?.["TotalPages"] === "number" ? d["TotalPages"] : 1;
      if (page + 1 >= total) break;
    }
    return out;
  } catch (err) {
    console.error(`[bing-wmt-client] GetLinkCounts error: ${errName(err)}`);
    return null;
  }
}

// ─── P-bing-5 : relevé quotidien (erreurs d'exploration, plans, trafic, sites) ───────────────
// Méthodes `GetCrawlIssues`, `GetFeeds`, `GetRankAndTrafficStats`, `GetUserSites` de l'API JSON
// Bing Webmaster. Comme pour P17, la documentation officielle n'a pas pu être relue d'ici : noms
// de champs à confirmer au premier relevé réel ; toute forme inattendue rend `null` ou une liste
// vide, jamais un chiffre inventé. L'URL d'appel porte la clé : elle n'est JAMAIS journalisée, et
// aucun message d'erreur ne la contient (statut HTTP ou nom d'erreur seulement).

export interface BingWmtProblemeExploration {
  readonly url: string;
  readonly codeHttp: number;
  /** Drapeau binaire `Issues` (1=301, 2=302, 4=4xx, 8=5xx, 16=robots.txt, 32=logiciel malveillant, 64=URL importante bloquée par robots.txt) : jamais à sommer. */
  readonly problemes: number;
  readonly liensEntrants: number;
}

export interface BingWmtPlan {
  readonly url: string;
  readonly type: string;
  readonly statut: string;
  readonly derniereLecture: Date | null;
  readonly taille: number;
}

export interface BingWmtTraficJour {
  readonly date: Date;
  readonly clics: number;
  readonly impressions: number;
}

export interface BingWmtSite {
  readonly url: string;
  readonly verifie: boolean;
}

/** Appel d'une méthode en lecture. `null` si clé absente, statut non 2xx, réponse illisible ou erreur réseau. */
async function lireListeBing(
  methode: "GetCrawlIssues" | "GetFeeds" | "GetRankAndTrafficStats" | "GetUserSites",
  avecSite: boolean,
): Promise<ReadonlyArray<Record<string, unknown>> | null> {
  const apiKey = process.env["BING_WMT_API_KEY"];
  if (!apiKey) return null;
  const siteUrl = process.env["NEXT_PUBLIC_SITE_URL"] ?? DEFAULT_SITE_URL;
  const url = `${BING_WMT_API}/${methode}?apikey=${encodeURIComponent(apiKey)}${
    avecSite ? `&siteUrl=${encodeURIComponent(siteUrl)}` : ""
  }`;
  try {
    const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(15_000) });
    if (!res.ok) {
      console.error(`[bing-wmt-client] ${methode} ${res.status}`);
      capturerMessage(`Bing WMT ${methode} ${res.status}`, {
        level: "warning",
        tags: { component: "bing-wmt-client", endpoint: methode },
      });
      return null;
    }
    const data = (await res.json()) as { d?: unknown };
    if (!Array.isArray(data.d)) return null;
    return data.d.filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null);
  } catch (err) {
    console.error(`[bing-wmt-client] ${methode} error: ${errName(err)}`);
    return null;
  }
}

const nombreBing = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

const dateBing = dateOuNull;

/** Pages en erreur d'exploration (code HTTP, nombre de problèmes). `null` si clé absente ou API en échec. */
export async function bingWmtGetCrawlIssues(): Promise<ReadonlyArray<BingWmtProblemeExploration> | null> {
  const rows = await lireListeBing("GetCrawlIssues", true);
  if (rows === null) return null;
  return rows.flatMap((r) =>
    typeof r["Url"] === "string"
      ? [
          {
            url: r["Url"],
            codeHttp: nombreBing(r["HttpCode"]),
            problemes: nombreBing(r["Issues"]),
            liensEntrants: nombreBing(r["InLinks"]),
          },
        ]
      : [],
  );
}

/** Plans de site (sitemaps) connus de Bing. `null` si clé absente ou API en échec. */
export async function bingWmtGetFeeds(): Promise<ReadonlyArray<BingWmtPlan> | null> {
  const rows = await lireListeBing("GetFeeds", true);
  if (rows === null) return null;
  return rows.flatMap((r) =>
    typeof r["Url"] === "string"
      ? [
          {
            url: r["Url"],
            type: typeof r["Type"] === "string" ? r["Type"] : "",
            statut: typeof r["Status"] === "string" ? r["Status"] : "",
            derniereLecture: dateBing(r["LastCrawled"]),
            taille: nombreBing(r["FileSize"]),
          },
        ]
      : [],
  );
}

/** Clics et impressions par jour, tout le site. `null` si clé absente ou API en échec. */
export async function bingWmtGetRankAndTrafficStats(): Promise<ReadonlyArray<BingWmtTraficJour> | null> {
  const rows = await lireListeBing("GetRankAndTrafficStats", true);
  if (rows === null) return null;
  return rows.flatMap((r) => {
    const date = dateBing(r["Date"]);
    const clics = nombreOuNull(r["Clicks"]);
    const impressions = nombreOuNull(r["Impressions"]);
    return date && clics !== null && impressions !== null ? [{ date, clics, impressions }] : [];
  });
}

/** Sites du compte Bing (vérifiés ou non). `null` si clé absente ou API en échec. */
export async function bingWmtGetUserSites(): Promise<ReadonlyArray<BingWmtSite> | null> {
  const rows = await lireListeBing("GetUserSites", false);
  if (rows === null) return null;
  return rows.flatMap((r) =>
    typeof r["Url"] === "string" ? [{ url: r["Url"], verifie: Boolean(r["IsVerified"]) }] : [],
  );
}

// ─── F158 : volume de recherche d'un mot-clé (marché Bing) ───────────────────
// Méthode `GetKeywordStats` (country=fr, language=fr-FR). Champs de réponse NON confirmés par
// Microsoft : lecture défensive, toute forme inattendue rend `null`. L'URL porte la clé : jamais
// journalisée, ni le message brut d'une erreur réseau (seulement le statut ou le nom d'erreur).

export const MOTIF_QUOTA_BING = "quota_bing";

export interface BingWmtKeywordLigne {
  readonly semaine: Date;
  readonly impressions: number;
}

export type LectureKw =
  { readonly lignes: ReadonlyArray<BingWmtKeywordLigne> } | { readonly quota: true } | null;

/** Impressions hebdomadaires Bing d'une requête. `null` si clé absente, erreur ou forme inconnue. */
export async function bingWmtGetKeywordStats(q: string): Promise<LectureKw> {
  const apiKey = process.env["BING_WMT_API_KEY"];
  if (!apiKey) return null;
  const url = `${BING_WMT_API}/GetKeywordStats?apikey=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(q)}&country=fr&language=fr-FR`;
  try {
    const res = await fetch(url, { method: "GET", signal: AbortSignal.timeout(15_000) });
    if (res.status === 429) {
      console.error("[bing-wmt-client] GetKeywordStats 429");
      return { quota: true };
    }
    if (!res.ok) {
      console.error(`[bing-wmt-client] GetKeywordStats ${res.status}`);
      return null;
    }
    const data = (await res.json()) as { d?: unknown };
    if (!Array.isArray(data.d)) return null;
    const lignes: BingWmtKeywordLigne[] = [];
    for (const r of data.d as Array<Record<string, unknown>>) {
      if (!r || typeof r !== "object") continue;
      const m =
        typeof r["Date"] === "string"
          ? /^\/Date\((-?\d{1,15})(?:[+-]\d{4})?\)\/$/.exec(r["Date"])
          : null;
      const imp = r["Impressions"];
      if (!m?.[1] || typeof imp !== "number" || !Number.isFinite(imp)) continue;
      lignes.push({ semaine: new Date(Number(m[1])), impressions: imp });
    }
    return { lignes };
  } catch (err) {
    console.error(`[bing-wmt-client] GetKeywordStats error: ${errName(err)}`);
    return null;
  }
}

// ─── P-bing-5 : relevé élargi (état de la clé, réglages, page × requête) ─────
// Noms des méthodes et de leurs paramètres à confirmer au premier relevé réel : une forme
// inattendue rend `null`. L'URL porte la clé : seul le statut est journalisé.

async function appelerBing(
  methode: string,
  params: Readonly<Record<string, string>>,
  corps?: Readonly<Record<string, unknown>>,
): Promise<{ readonly d: unknown } | "refusee" | null> {
  const apiKey = process.env["BING_WMT_API_KEY"];
  if (!apiKey) return null;
  const q = new URLSearchParams({ apikey: apiKey, ...params });
  try {
    const res = await fetch(`${BING_WMT_API}/${methode}?${q.toString()}`, {
      method: corps ? "POST" : "GET",
      ...(corps
        ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) }
        : {}),
      signal: AbortSignal.timeout(DELAI_MS),
    });
    if (!res.ok) {
      console.error(`[bing-wmt-client] ${methode} ${res.status}`);
      return (await cleBingRefusee(res)) ? "refusee" : null;
    }
    const data = (await res.json()) as { d?: unknown };
    return { d: data.d ?? null };
  } catch (err) {
    console.error(`[bing-wmt-client] ${methode} error: ${errName(err)}`);
    return null;
  }
}

const siteBing = (): string => process.env["NEXT_PUBLIC_SITE_URL"] ?? DEFAULT_SITE_URL;

/** `"refusee"` : clé révoquée ou invalide ; `null` : on ne sait pas. */
export async function bingWmtEtatCle(): Promise<"ok" | "refusee" | null> {
  const r = await appelerBing("GetUserSites", {});
  return r === null ? null : r === "refusee" ? "refusee" : "ok";
}

/** Réponse brute d'un réglage (lue pour en faire une empreinte), `null` si illisible. */
export async function bingWmtGetReglage(methode: string): Promise<unknown> {
  const siteUrl = siteBing();
  const r =
    methode === "GetChildrenUrlInfo"
      ? await appelerBing(
          methode,
          {},
          {
            siteUrl,
            url: `${siteUrl.replace(/\/+$/, "")}/`,
            page: 0,
            filterProperties: {
              CrawlDateFilter: 0,
              DiscoveredDateFilter: 0,
              DocFlagsFilters: 0,
              HttpCodeFilters: 0,
            },
          },
        )
      : await appelerBing(methode, {
          siteUrl,
          ...(methode === "GetSiteRoles" ? { includeAllSubdomains: "false" } : {}),
        });
  return r === null || r === "refusee" ? null : r.d;
}

export async function bingWmtGetPageRequete(
  methode: string,
  p: { readonly page: string; readonly query: string },
): Promise<ReadonlyArray<unknown> | null> {
  const r = await appelerBing(methode, {
    siteUrl: siteBing(),
    ...(methode === "GetPageQueryStats" || methode === "GetQueryPageDetailStats"
      ? { page: p.page }
      : {}),
    ...(methode === "GetPageQueryStats" ? {} : { query: p.query }),
  });
  if (r === null || r === "refusee") return null;
  return Array.isArray(r.d) ? r.d : null;
}

/**
 * P-bing-6 : appels qui ÉCRIVENT chez Bing (`FetchUrl`, `SubmitFeed`). `refus` = réponse non 2xx
 * (rien n'a été pris) ; `inconnu` = réseau coupé ou délai (peut avoir été pris : ne pas renvoyer).
 */
async function ecrireBing(
  methode: "FetchUrl" | "SubmitFeed",
  champs: Readonly<Record<string, string>>,
): Promise<"ok" | "refus" | "inconnu"> {
  const apiKey = process.env["BING_WMT_API_KEY"];
  if (!apiKey) return "refus";
  const siteUrl = process.env["NEXT_PUBLIC_SITE_URL"] ?? DEFAULT_SITE_URL;
  try {
    const res = await fetch(`${BING_WMT_API}/${methode}?apikey=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ siteUrl, ...champs }),
      signal: AbortSignal.timeout(DELAI_MS),
    });
    if (res.ok) return "ok";
    console.error(`[bing-wmt-client] ${methode} ${res.status}`);
    return "refus";
  } catch (err) {
    console.error(`[bing-wmt-client] ${methode} error: ${errName(err)}`);
    return "inconnu";
  }
}

export const bingWmtFetchUrl = (url: string) => ecrireBing("FetchUrl", { url });
export const bingWmtSubmitFeed = (feedUrl: string) => ecrireBing("SubmitFeed", { feedUrl });
