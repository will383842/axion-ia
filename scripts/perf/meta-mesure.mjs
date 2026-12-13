/**
 * Mesure AVANT / APRÈS des pages dont titre et description ont été réécrits
 * (chantier « Mots qui font cliquer les décideurs », phase 1c / pôle H).
 *
 *   node scripts/perf/meta-mesure.mjs --urls urls.txt --date 2026-12-10 --out-dir meta-mesure
 *        [--end-offset-days 3] [--today 2026-12-20]
 *
 * Entrée : un fichier d'URL du site (une par ligne, `#` = commentaire) et la date
 * de changement D (jour de la réexploration par Google, pas de la fusion).
 * Fenêtres, en jours civils UTC :
 *   avant     = [D-28 ; D-1]
 *   après 14  = [D ; D+13]
 *   après 28  = [D ; D+27]
 * Une fenêtre dont la fin dépasse (aujourd'hui - décalage GSC) est marquée
 * « incomplete » : ses chiffres sont partiels, à ne pas conclure.
 *
 * Sortie : meta-mesure-par-url.csv + meta-mesure-resume.json + meta-mesure-resume.md.
 * ⛔ Dépôt public, journaux publics : AUCUNE requête de recherche n'est demandée
 * (dimension `page` uniquement) ; seulement des URL du site et des chiffres.
 * Lecture seule (searchAnalytics/query). Jamais l'API Indexing.
 *
 * Lecture des résultats : on juge les CLICS À POSITION ÉGALE, pas le CTR seul
 * (Search Console mélange les impressions d'AI Overviews / AI Mode dans « Web »).
 * Une page n'est « comparable » que si sa position moyenne bouge de moins de
 * POSITION_EGALE rang entre avant et après.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  getAccessToken,
  fetchPageRows,
  fetchAllRows,
  ROW_LIMIT,
} from "./export-gsc-search-analytics.mjs";

export const POSITION_EGALE = 1.5;
export const FENETRES = ["avant", "apres14", "apres28"];

const DAY = 86400_000;
const fmt = (d) => d.toISOString().slice(0, 10);

export function parseDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s ?? ""))
    throw new Error(`Date invalide (AAAA-MM-JJ attendu) : ${s}`);
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || fmt(d) !== s) throw new Error(`Date invalide : ${s}`);
  return d;
}

export function parseArgs(argv) {
  const o = { urls: null, date: null, outDir: "meta-mesure", endOffsetDays: 3, today: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--urls") o.urls = argv[++i];
    else if (a === "--date") o.date = argv[++i];
    else if (a === "--out-dir") o.outDir = argv[++i];
    else if (a === "--end-offset-days") o.endOffsetDays = Number(argv[++i]);
    else if (a === "--today") o.today = argv[++i];
    else throw new Error(`Option inconnue : ${a}`);
  }
  if (!o.urls) throw new Error("--urls est requis");
  if (!o.date) throw new Error("--date est requis");
  parseDate(o.date);
  if (o.today) parseDate(o.today);
  if (!Number.isInteger(o.endOffsetDays) || o.endOffsetDays < 0) {
    throw new Error("--end-offset-days doit être un entier >= 0");
  }
  return o;
}

/** URL normalisée : sans fragment ni paramètres, sans « / » final (sauf racine). */
export function normaliserUrl(u) {
  let url;
  try {
    url = new URL(u.trim());
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol)) return null;
  const p = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
  return `${url.protocol}//${url.host.toLowerCase()}${p}`;
}

export function lireUrls(texte) {
  const vues = new Set();
  for (const brut of texte.split(/\r?\n/)) {
    const ligne = brut.replace(/#.*$/, "").trim();
    if (!ligne) continue;
    const n = normaliserUrl(ligne);
    if (!n) throw new Error(`Ligne qui n'est pas une URL : ${ligne.slice(0, 80)}`);
    vues.add(n);
  }
  return [...vues];
}

/** Trois fenêtres autour de la date de changement, + drapeau « incomplète ». */
export function fenetres(date, today, endOffsetDays) {
  const d = parseDate(date).getTime();
  const limite = parseDate(today).getTime() - endOffsetDays * DAY;
  const mk = (debut, fin) => ({
    startDate: fmt(new Date(debut)),
    endDate: fmt(new Date(fin)),
    incomplete: fin > limite,
  });
  return {
    avant: mk(d - 28 * DAY, d - DAY),
    apres14: mk(d, d + 13 * DAY),
    apres28: mk(d, d + 27 * DAY),
  };
}

/** Lignes GSC (keys[0] = page) → Map url normalisée → {clicks, impressions, position}. */
export function indexerLignes(rows) {
  const m = new Map();
  for (const r of rows) {
    const u = normaliserUrl(r.keys?.[0] ?? "");
    if (!u) continue;
    const e = m.get(u) ?? { clicks: 0, impressions: 0, posPond: 0 };
    const imp = r.impressions ?? 0;
    e.clicks += r.clicks ?? 0;
    e.impressions += imp;
    e.posPond += (r.position ?? 0) * imp;
    m.set(u, e);
  }
  return m;
}

export function metriques(e) {
  const clicks = e?.clicks ?? 0;
  const impressions = e?.impressions ?? 0;
  return {
    clicks,
    impressions,
    ctr: impressions > 0 ? clicks / impressions : 0,
    position: impressions > 0 ? e.posPond / impressions : null,
  };
}

const arrondi = (x, n) => (x === null ? null : Math.round(x * 10 ** n) / 10 ** n);

/** Écart après − avant, ramené à 28 jours pour les clics et impressions (14 j × 2). */
export function comparer(avant, apres, joursApres) {
  const k = 28 / joursApres;
  const dPos =
    avant.position !== null && apres.position !== null ? apres.position - avant.position : null;
  return {
    clicks: arrondi(apres.clicks * k - avant.clicks, 2),
    impressions: arrondi(apres.impressions * k - avant.impressions, 2),
    ctr: arrondi(apres.ctr - avant.ctr, 4),
    position: arrondi(dPos, 2),
    positionEgale: dPos !== null && Math.abs(dPos) < POSITION_EGALE,
  };
}

/** Résultat par URL : métriques par fenêtre + écarts. */
export function calculerParUrl(urls, parFenetre) {
  return urls.map((url) => {
    const avant = metriques(parFenetre.avant.get(url));
    const apres14 = metriques(parFenetre.apres14.get(url));
    const apres28 = metriques(parFenetre.apres28.get(url));
    return {
      url,
      avant,
      apres14,
      apres28,
      ecart14: comparer(avant, apres14, 14),
      ecart28: comparer(avant, apres28, 28),
    };
  });
}

function agreger(lignes, cle) {
  let clicks = 0,
    impressions = 0,
    posPond = 0;
  for (const l of lignes) {
    const m = l[cle];
    clicks += m.clicks;
    impressions += m.impressions;
    if (m.position !== null) posPond += m.position * m.impressions;
  }
  return metriques({ clicks, impressions, posPond });
}

/** Résumé agrégé : totaux, écarts, et part de pages comparables « à position égale ». */
export function resumer(parUrl, fen) {
  const total = {
    avant: agreger(parUrl, "avant"),
    apres14: agreger(parUrl, "apres14"),
    apres28: agreger(parUrl, "apres28"),
  };
  const comparables = parUrl.filter((l) => l.ecart28.positionEgale);
  const egale = {
    pages: comparables.length,
    clicsAvant: comparables.reduce((s, l) => s + l.avant.clicks, 0),
    clicsApres28: comparables.reduce((s, l) => s + l.apres28.clicks, 0),
  };
  return {
    pages: parUrl.length,
    pagesAvecImpressionsAvant: parUrl.filter((l) => l.avant.impressions > 0).length,
    pagesAvecImpressionsApres28: parUrl.filter((l) => l.apres28.impressions > 0).length,
    pagesEnBaisseDeClics28: parUrl.filter((l) => l.ecart28.clicks < 0).length,
    pagesEnHausseDeClics28: parUrl.filter((l) => l.ecart28.clicks > 0).length,
    fenetres: fen,
    total: {
      avant: arrondiM(total.avant),
      apres14: arrondiM(total.apres14),
      apres28: arrondiM(total.apres28),
      ecart14: comparer(total.avant, total.apres14, 14),
      ecart28: comparer(total.avant, total.apres28, 28),
    },
    aPositionEgale: { seuilRang: POSITION_EGALE, ...egale },
    avertissements: [
      ...(fen.apres14.incomplete ? ["fenêtre après 14 j incomplète : chiffres partiels"] : []),
      ...(fen.apres28.incomplete ? ["fenêtre après 28 j incomplète : chiffres partiels"] : []),
      ...(parUrl.length < 30
        ? [
            "moins de 30 pages : l'écart ne prouve rien sans groupe témoin et intervalle d'incertitude",
          ]
        : []),
    ],
  };
}

const arrondiM = (m) => ({
  clicks: m.clicks,
  impressions: m.impressions,
  ctr: arrondi(m.ctr, 4),
  position: arrondi(m.position, 2),
});

const cellule = (v) => (v === null || v === undefined ? "" : String(v));

export function versCsv(parUrl) {
  const cols = ["url"];
  for (const f of FENETRES)
    for (const k of ["clicks", "impressions", "ctr", "position"]) cols.push(`${f}_${k}`);
  for (const e of ["ecart14", "ecart28"])
    for (const k of ["clicks", "impressions", "ctr", "position", "positionEgale"])
      cols.push(`${e}_${k}`);
  const lignes = parUrl.map((l) => {
    const v = [`"${l.url.replace(/"/g, '""')}"`];
    for (const f of FENETRES) {
      const m = l[f];
      v.push(m.clicks, m.impressions, arrondi(m.ctr, 4), cellule(arrondi(m.position, 2)));
    }
    for (const e of ["ecart14", "ecart28"]) {
      const x = l[e];
      v.push(x.clicks, x.impressions, x.ctr, cellule(x.position), x.positionEgale);
    }
    return v.join(",");
  });
  return [cols.join(","), ...lignes].join("\n") + "\n";
}

export function versMarkdown(r, date) {
  const t = r.total;
  const lig = (nom, m) =>
    `| ${nom} | ${m.clicks} | ${m.impressions} | ${(m.ctr * 100).toFixed(2)} % | ${m.position ?? "—"} |`;
  const f = r.fenetres;
  return [
    `# Mesure avant / après — changement du ${date}`,
    "",
    `Pages suivies : ${r.pages} (avec impressions avant : ${r.pagesAvecImpressionsAvant}, après 28 j : ${r.pagesAvecImpressionsApres28}).`,
    "",
    `Fenêtres : avant ${f.avant.startDate}→${f.avant.endDate} · après 14 j ${f.apres14.startDate}→${f.apres14.endDate}${f.apres14.incomplete ? " (incomplète)" : ""} · après 28 j ${f.apres28.startDate}→${f.apres28.endDate}${f.apres28.incomplete ? " (incomplète)" : ""}.`,
    "",
    "| Période | Clics | Impressions | CTR | Position moyenne |",
    "|---|---|---|---|---|",
    lig("Avant (28 j)", t.avant),
    lig("Après 14 j", t.apres14),
    lig("Après 28 j", t.apres28),
    "",
    `Écart à 28 j (après − avant) : clics ${t.ecart28.clicks}, impressions ${t.ecart28.impressions}, CTR ${(t.ecart28.ctr * 100).toFixed(2)} points, position ${t.ecart28.position ?? "—"}.`,
    `Écart à 14 j, ramené à 28 j : clics ${t.ecart14.clicks}, impressions ${t.ecart14.impressions}.`,
    "",
    `À position égale (écart de rang < ${r.aPositionEgale.seuilRang}) : ${r.aPositionEgale.pages} pages, clics ${r.aPositionEgale.clicsAvant} avant → ${r.aPositionEgale.clicsApres28} après 28 j.`,
    `Pages en baisse de clics à 28 j : ${r.pagesEnBaisseDeClics28} · en hausse : ${r.pagesEnHausseDeClics28}.`,
    "",
    ...(r.avertissements.length
      ? ["**Avertissements**", ...r.avertissements.map((a) => `- ${a}`), ""]
      : []),
    "Aucune requête de recherche dans ce relevé : URL du site et chiffres seulement.",
    "",
  ].join("\n");
}

async function lireFenetre(token, w) {
  const fetchPage = (startRow, rowLimit) =>
    fetchPageRows(token, {
      startDate: w.startDate,
      endDate: w.endDate,
      dimensions: ["page"],
      searchType: "web",
      dataState: "final",
      rowLimit,
      startRow,
    });
  return indexerLignes(await fetchAllRows(fetchPage, ROW_LIMIT));
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const urls = lireUrls(await fs.readFile(o.urls, "utf8"));
  if (urls.length === 0) throw new Error("Aucune URL dans le fichier d'entrée");
  const fen = fenetres(o.date, o.today ?? fmt(new Date()), o.endOffsetDays);
  const token = await getAccessToken();
  const parFenetre = {};
  for (const f of FENETRES) parFenetre[f] = await lireFenetre(token, fen[f]);
  const parUrl = calculerParUrl(urls, parFenetre);
  const resume = resumer(parUrl, fen);
  await fs.mkdir(o.outDir, { recursive: true });
  await fs.writeFile(path.join(o.outDir, "meta-mesure-par-url.csv"), versCsv(parUrl), "utf8");
  await fs.writeFile(
    path.join(o.outDir, "meta-mesure-resume.json"),
    JSON.stringify(resume, null, 2) + "\n",
    "utf8",
  );
  await fs.writeFile(
    path.join(o.outDir, "meta-mesure-resume.md"),
    versMarkdown(resume, o.date),
    "utf8",
  );
  // Journal public : comptes seulement.
  console.log(`[meta-mesure] pages=${resume.pages} avertissements=${resume.avertissements.length}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error("[meta-mesure] error:", err?.message ?? err);
    process.exit(1);
  });
}
