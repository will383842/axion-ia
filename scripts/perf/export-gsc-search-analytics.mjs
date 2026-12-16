/**
 * Export hebdomadaire des PERFORMANCES DE RECHERCHE Google Search Console.
 *
 * 🔴 RENOMMÉ le 2026-08-16 — GEO-032 (audit GEO/AEO du 2026-08-14, lot 16).
 *
 * Ce script s'appelait `export-gsc-crawl-stats` et écrivait
 * `_AUDIT/crawl-stats-YYYY-WW.csv`. Son en-tête promettait quatre mesures :
 * ratio de crawl Googlebot, pages les plus crawlées, types de fichiers
 * priorisés, codes HTTP rencontrés. **Il n'en produisait aucune.**
 *
 * Ce qu'il interroge réellement, et a toujours interrogé, c'est
 * `searchAnalytics/query` avec `dimensions: ["page"]` — dont les colonnes sont
 * `page,impressions,clicks,ctr,position`. Ce sont des données de PERFORMANCE
 * (ce que les internautes ont vu et cliqué), pas d'EXPLORATION (ce que
 * Googlebot est venu chercher). Les deux ne se recoupent pas : une page peut
 * être crawlée sans jamais apparaître, et inversement.
 *
 * 🔑 POURQUOI ÇA NE SERA PAS « RÉPARÉ » — ne retentez pas.
 * Le rapport « Statistiques d'exploration » de Search Console **n'a pas d'API
 * publique** : il n'existe que dans l'interface web. La mesure promise n'était
 * donc pas seulement absente, elle était **irréalisable telle qu'écrite**. Pour
 * de vraies données d'exploration, la source est ailleurs : les journaux du
 * serveur (Caddy), filtrés sur l'agent Googlebot.
 *
 * ⚠️ CONSÉQUENCE À CONNAÎTRE. Le seuil « budget de crawl < 30 % de la
 * production = ROUGE » cité dans plusieurs documents d'audit **n'a jamais été
 * mesuré**, faute de données d'exploration. Toute conclusion tirée de ces CSV
 * sur le comportement de Googlebot repose sur les mauvaises colonnes.
 *
 * Ce que ce script mesure vraiment, et qui reste utile :
 *  - les pages qui rapportent des impressions et des clics, semaine par semaine
 *  - la position moyenne et son évolution
 *  - le suivi dans la durée de l'effet des publications sur la visibilité
 *
 * Auth : **OAuth refresh_token flow**, aligné avec `src/server/content-gen/seo/gsc-client.ts`
 * (commit f2ba3ec — worker keyword-sync). Réutilise les 3 credentials OAuth
 * Desktop client + refresh long-lived setup dans la conv parallèle GCP.
 *
 * Env vars requises (GH secrets) :
 *  - `GSC_OAUTH_CLIENT_ID`
 *  - `GSC_OAUTH_CLIENT_SECRET`
 *  - `GSC_OAUTH_REFRESH_TOKEN`
 *  - `GSC_PROPERTY_URL` (ex: `sc-domain:axion-ia.com`) — GH variable
 *
 * Fail-soft : si credentials absents / token refresh expire / quota épuisé →
 * log warn et skip CSV (workflow GH Actions marque success pour ne pas spammer).
 *
 * Usage local :
 *   set -a && source ../.secrets/api-tokens.env && set +a
 *   node scripts/perf/export-gsc-search-analytics.mjs
 *
 * Doc API : https://developers.google.com/webmaster-tools/v1/searchanalytics/query
 */

import { promises as fs } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const PROPERTY_URL = process.env.GSC_PROPERTY_URL ?? "sc-domain:axion-ia.com";

/**
 * Convertit Date → semaine ISO 8601 (e.g. "2026-W20").
 * Source de vérité : https://en.wikipedia.org/wiki/ISO_week_date
 */
function isoWeek(d = new Date()) {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNum).padStart(2, "0")}`;
}

/**
 * Refresh access_token via OAuth refresh_token flow.
 * Pattern identique à `src/server/content-gen/seo/gsc-client.ts` (cohérence
 * stack auth GSC end-to-end).
 */
export async function getAccessToken() {
  const clientId = process.env.GSC_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GSC_OAUTH_CLIENT_SECRET;
  const refreshToken = process.env.GSC_OAUTH_REFRESH_TOKEN;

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

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`GSC OAuth refresh failed: ${res.status} ${text.slice(0, 200)}`);
  }

  const data = await res.json();
  if (!data.access_token) {
    throw new Error("GSC OAuth response missing access_token");
  }
  return data.access_token;
}

/**
 * Query GSC searchAnalytics — top 1000 pages crawlées sur les 7 derniers jours.
 */
async function fetchTopPages(token) {
  const end = new Date();
  const start = new Date(end.getTime() - 7 * 86400_000);
  const fmt = (d) => d.toISOString().slice(0, 10);
  const res = await fetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(PROPERTY_URL)}/searchAnalytics/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        startDate: fmt(start),
        endDate: fmt(end),
        dimensions: ["page"],
        rowLimit: 1000,
        dataState: "all",
      }),
    },
  );
  if (!res.ok) {
    // Statut seul : le journal du dépôt est public.
    throw new Error(`GSC API query failed: ${res.status}`);
  }
  return res.json();
}

/**
 * Convertit la réponse GSC en CSV propre.
 * Colonnes : page, impressions, clicks, ctr, position
 */
function rowsToCsv(rows) {
  const header = "page,impressions,clicks,ctr,position";
  const lines = rows.map((r) => {
    const page = (r.keys?.[0] ?? "").replace(/[",\n]/g, " ");
    const impressions = r.impressions ?? 0;
    const clicks = r.clicks ?? 0;
    const ctr = r.ctr ?? 0;
    const position = r.position ?? 0;
    return `"${page}",${impressions},${clicks},${ctr.toFixed(4)},${position.toFixed(2)}`;
  });
  return [header, ...lines].join("\n");
}

/**
 * Mode « export complet » (option `--dimensions`), à la demande.
 *
 *   node scripts/perf/export-gsc-search-analytics.mjs \
 *     --dimensions page,query --out export.csv --paginate [--months 16] [--end-offset-days 3]
 *
 * Sans `--dimensions`, le comportement historique (top 1000 pages sur 7 jours,
 * fail-soft) est strictement inchangé. Dans ce mode, toute erreur sort en code 1
 * (un export à la demande qui échoue ne doit pas passer pour vert).
 *
 * ⛔ Dépôt public, journaux publics : ce mode n'affiche JAMAIS une requête ni une
 * URL, uniquement des comptes de lignes.
 */
export const ROW_LIMIT = 25000;
const DIMENSIONS_AUTORISEES = new Set(["page", "query", "device", "country", "date"]);

export function parseArgs(argv) {
  const opts = { dimensions: null, out: null, paginate: false, months: 16, endOffsetDays: 3 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dimensions") opts.dimensions = (argv[++i] ?? "").split(",").filter(Boolean);
    else if (a === "--out") opts.out = argv[++i] ?? null;
    else if (a === "--paginate") opts.paginate = true;
    else if (a === "--months") opts.months = Number(argv[++i]);
    else if (a === "--end-offset-days") opts.endOffsetDays = Number(argv[++i]);
    else throw new Error(`Option inconnue : ${a}`);
  }
  if (opts.dimensions) {
    if (!opts.out) throw new Error("--out est requis avec --dimensions");
    for (const d of opts.dimensions) {
      if (!DIMENSIONS_AUTORISEES.has(d)) throw new Error(`Dimension non supportée : ${d}`);
    }
    if (!Number.isInteger(opts.months) || opts.months < 1 || opts.months > 16) {
      throw new Error("--months doit être un entier entre 1 et 16");
    }
    if (!Number.isInteger(opts.endOffsetDays) || opts.endOffsetDays < 0) {
      throw new Error("--end-offset-days doit être un entier >= 0");
    }
  }
  return opts;
}

/** Fenêtre [début, fin] en UTC : fin = aujourd'hui - endOffsetDays, début = fin - months mois. */
export function fenetreExport(now, months, endOffsetDays) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  end.setUTCDate(end.getUTCDate() - endOffsetDays);
  const start = new Date(end);
  start.setUTCMonth(start.getUTCMonth() - months);
  const fmt = (d) => d.toISOString().slice(0, 10);
  return { startDate: fmt(start), endDate: fmt(end) };
}

/**
 * Pagine par startRow jusqu'à épuisement : une page de moins de `rowLimit`
 * lignes est la dernière. `fetchPage(startRow, rowLimit)` rend un tableau de lignes.
 */
export async function fetchAllRows(fetchPage, rowLimit = ROW_LIMIT) {
  const all = [];
  for (let startRow = 0; ; startRow += rowLimit) {
    const rows = await fetchPage(startRow, rowLimit);
    for (const r of rows) all.push(r);
    if (rows.length < rowLimit) break;
  }
  return all;
}

function csvCell(v) {
  // Anti-injection de formule à l'ouverture dans Excel / Sheets.
  let t = String(v);
  if (/^[=+\-@\t\r\n]/.test(t)) t = `'${t}`;
  return `"${t.replace(/"/g, '""').replace(/[\r\n]+/g, " ")}"`;
}

export function rowsToCsvDimensions(rows, dimensions) {
  const header = [...dimensions, "clicks", "impressions", "ctr", "position"].join(",");
  const lines = rows.map((r) =>
    [
      ...dimensions.map((_, i) => csvCell(r.keys?.[i] ?? "")),
      r.clicks ?? 0,
      r.impressions ?? 0,
      (r.ctr ?? 0).toFixed(4),
      (r.position ?? 0).toFixed(2),
    ].join(","),
  );
  return [header, ...lines].join("\n") + "\n";
}

export async function fetchPageRows(token, body) {
  const res = await fetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(PROPERTY_URL)}/searchAnalytics/query`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (!res.ok) {
    // Statut seulement : le corps de réponse n'est jamais journalisé.
    throw new Error(`GSC API query failed: ${res.status}`);
  }
  const data = await res.json();
  return data.rows ?? [];
}

async function exportComplet(opts) {
  const token = await getAccessToken();
  const { startDate, endDate } = fenetreExport(new Date(), opts.months, opts.endOffsetDays);
  const fetchPage = (startRow, rowLimit) =>
    fetchPageRows(token, {
      startDate,
      endDate,
      dimensions: opts.dimensions,
      searchType: "web",
      dataState: "final",
      rowLimit,
      startRow,
    });
  const rows = opts.paginate ? await fetchAllRows(fetchPage) : await fetchPage(0, ROW_LIMIT);
  await fs.writeFile(opts.out, rowsToCsvDimensions(rows, opts.dimensions), "utf8");
  console.log(
    `[gsc-export] dimensions=${opts.dimensions.join("+")} période=${startDate}..${endDate} lignes=${rows.length}`,
  );
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.dimensions) {
    try {
      await exportComplet(opts);
    } catch (err) {
      console.error("[gsc-export] error:", err?.message ?? err);
      process.exit(1);
    }
    return;
  }
  if (
    !process.env.GSC_OAUTH_CLIENT_ID ||
    !process.env.GSC_OAUTH_CLIENT_SECRET ||
    !process.env.GSC_OAUTH_REFRESH_TOKEN
  ) {
    console.warn(
      "[gsc-search-analytics] GSC_OAUTH_* credentials absent — skip (fail-soft). Set GSC_OAUTH_CLIENT_ID, GSC_OAUTH_CLIENT_SECRET, GSC_OAUTH_REFRESH_TOKEN.",
    );
    return;
  }
  try {
    const token = await getAccessToken();
    const data = await fetchTopPages(token);
    const rows = data.rows ?? [];
    const csv = rowsToCsv(rows);
    const week = isoWeek();
    const outDir = path.join(process.cwd(), "_AUDIT");
    await fs.mkdir(outDir, { recursive: true });
    const outFile = path.join(outDir, `search-analytics-${week}.csv`);
    await fs.writeFile(outFile, csv, "utf8");
    console.log(`[gsc-search-analytics] export OK → ${outFile} (${rows.length} rows)`);
  } catch (err) {
    console.error("[gsc-search-analytics] error:", err?.message ?? err);
    // Exit 0 pour fail-soft côté workflow.
    process.exit(0);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
