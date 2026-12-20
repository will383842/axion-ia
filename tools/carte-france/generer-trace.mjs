/**
 * Génère LE tracé du socle « carte de France » : `src/lib/carte-france/trace-*.ts`.
 *
 * Source : IGN, Admin Express (COG 2018), publiée au format GeoJSON par Grégoire David
 * (`gregoiredavid/france-geojson`) à partir de data.gouv.fr. Licence : Licence Ouverte /
 * Open Licence (Etalab) : réutilisation libre, y compris commerciale, avec mention de la source.
 *
 * Usage (une seule fois ; le résultat est commité) :
 *   pnpm exec tsx tools/carte-france/generer-trace.mjs <dossier-des-geojson>
 * Fichiers attendus dans le dossier : metropole.geojson, regions.geojson (13 régions),
 * departements.geojson (96), regions-avec-outre-mer.geojson, departements-avec-outre-mer.geojson.
 * Sans argument, ils sont téléchargés.
 *
 * Repère : celui de `projeter()` (src/lib/equipe/geo.ts), 1 000 unités de large. Les territoires
 * d'outre-mer sont projetés à part (équirectangulaire locale) dans un encart de 100 × 80.
 * Simplification : Douglas-Peucker, tolérance en unités du repère ; îlots sous le seuil écartés.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { projeter } from "../../src/lib/equipe/geo.ts";

const BASE = "https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/";
const FICHIERS = [
  "metropole",
  "regions",
  "departements",
  "regions-avec-outre-mer",
  "departements-avec-outre-mer",
];
const dossier = process.argv[2];
async function charger(nom) {
  const chemin = dossier ? `${dossier}/${nom}.geojson` : null;
  if (chemin && existsSync(chemin)) return JSON.parse(readFileSync(chemin, "utf8"));
  return await (await fetch(`${BASE}${nom}.geojson`)).json();
}
const G = Object.fromEntries(await Promise.all(FICHIERS.map(async (n) => [n, await charger(n)])));
const sortie = (f) => fileURLToPath(new URL(`../../src/lib/carte-france/${f}`, import.meta.url));

function distSegment(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
function dp(pts, tol) {
  if (pts.length < 3) return pts;
  const garde = new Uint8Array(pts.length);
  garde[0] = garde[pts.length - 1] = 1;
  const pile = [[0, pts.length - 1]];
  while (pile.length) {
    const [i, j] = pile.pop();
    let max = 0;
    let k = -1;
    for (let m = i + 1; m < j; m++) {
      const d = distSegment(pts[m], pts[i], pts[j]);
      if (d > max) {
        max = d;
        k = m;
      }
    }
    if (max > tol && k > 0) {
      garde[k] = 1;
      pile.push([i, k], [k, j]);
    }
  }
  return pts.filter((_, i) => garde[i]);
}
const aire = (pts) => {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
};
const polygones = (geom) => (geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates);

/** Anneaux extérieurs projetés, simplifiés, en entiers. */
function anneaux(geom, proj, tol, aireMin) {
  return polygones(geom)
    .map((poly) => poly[0].map(([lon, lat]) => proj(lat, lon)).filter(Boolean))
    .filter((r) => r.length > 3 && aire(r) >= aireMin)
    .map((r) => dp(r, tol))
    .filter((r) => r.length >= 4 && aire(r) >= aireMin * 0.5);
}
function chemin(rings, dec = 0) {
  const f = 10 ** dec;
  const arr = (v) => Math.round(v * f);
  const txt = (n) => (dec === 0 ? String(n) : String(n / f));
  let d = "";
  for (const ring of rings) {
    const r = ring.map(([x, y]) => [arr(x), arr(y)]);
    const pts = r.filter((p, i) => i === 0 || p[0] !== r[i - 1][0] || p[1] !== r[i - 1][1]);
    if (pts.length > 1 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1]) pts.pop();
    if (pts.length < 3) continue;
    let prec = pts[0];
    const s = [];
    for (const p of pts.slice(1)) {
      s.push(`${txt(p[0] - prec[0])} ${txt(p[1] - prec[1])}`);
      prec = p;
    }
    d += `M${txt(pts[0][0])} ${txt(pts[0][1])}l${s.join(" ").replace(/ -/g, "-")}z`;
  }
  return d;
}
const metro = (lat, lon) => {
  const p = projeter(lat, lon);
  return p ? [p.x, p.y] : null;
};

// Encart d'outre-mer : projection locale, ajustée dans 100 × 80 (marge 6).
function encart(geom) {
  const pts = polygones(geom).flatMap((poly) => poly[0]);
  const lat0 = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const proj = (lat, lon) => [lon * k, -lat];
  const tous = pts.map(([lon, lat]) => proj(lat, lon));
  const minX = Math.min(...tous.map((p) => p[0]));
  const maxX = Math.max(...tous.map((p) => p[0]));
  const minY = Math.min(...tous.map((p) => p[1]));
  const maxY = Math.max(...tous.map((p) => p[1]));
  const e = Math.min(88 / (maxX - minX), 68 / (maxY - minY));
  const ox = 50 - ((maxX + minX) / 2) * e;
  const oy = 40 - ((maxY + minY) / 2) * e;
  const fit = (lat, lon) => {
    const [x, y] = proj(lat, lon);
    return [x * e + ox, y * e + oy];
  };
  return chemin(anneaux(geom, fit, 0.6, 1.5));
}

const parCode = (fc) => Object.fromEntries(fc.features.map((f) => [f.properties.code, f.geometry]));
const regionsMetro = parCode(G.regions);
const depMetro = parCode(G.departements);
const depTous = parCode(G["departements-avec-outre-mer"]);
const DROM = ["971", "972", "973", "974", "976"];

const contour = chemin(
  anneaux(G.metropole.geometry ?? G.metropole.features[0].geometry, metro, 1.5, 40),
);
const regions = Object.fromEntries(
  Object.entries(regionsMetro).map(([c, g]) => [c, chemin(anneaux(g, metro, 1.5, 12))]),
);
const departements = Object.fromEntries(
  Object.entries(depMetro).map(([c, g]) => {
    // Tolérance proportionnelle à la taille : les petits départements (Paris, petite couronne) restent lisibles
    // quand la fiche collaborateur les agrandit (`zoom-departement.ts`).
    const brut = polygones(g).flatMap((poly) =>
      poly[0].map(([lon, lat]) => metro(lat, lon)).filter(Boolean),
    );
    const xs = brut.map((p) => p[0]);
    const ys = brut.map((p) => p[1]);
    const taille = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    return [c, chemin(anneaux(g, metro, Math.min(1.1, taille * 0.04), 1), taille < 45 ? 1 : 0)];
  }),
);
const outreMer = Object.fromEntries(DROM.map((c) => [c, encart(depTous[c])]));

const entete = (titre) => `/**
 * ${titre}
 * GÉNÉRÉ par tools/carte-france/generer-trace.mjs : ne pas modifier à la main.
 * Source : IGN, Admin Express COG 2018, via gregoiredavid/france-geojson (data.gouv.fr).
 * Licence : Licence Ouverte / Open Licence (Etalab) : réutilisation libre, mention de la source.
 * Repère : celui de \`projeter()\` (src/lib/equipe/geo.ts), 1 000 unités de large.
 */
`;
const objet = (o) =>
  `{\n${Object.entries(o)
    .map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},\n`)
    .join("")}}`;

writeFileSync(
  sortie("trace-contour.ts"),
  `${entete("Contour de la France métropolitaine (Corse comprise), UN seul tracé.")}export const CONTOUR_FRANCE_PATH =\n  ${JSON.stringify(contour)};\n`,
);
writeFileSync(
  sortie("trace-regions.ts"),
  `${entete("Contours des 13 régions métropolitaines, par CODE INSEE de région.")}export const TRACE_REGIONS: Readonly<Record<string, string>> = ${objet(regions)};\n`,
);
writeFileSync(
  sortie("trace-departements.ts"),
  `${entete("Contours des 96 départements métropolitains, par code de département.")}export const TRACE_DEPARTEMENTS: Readonly<Record<string, string>> = ${objet(departements)};\n`,
);
writeFileSync(
  sortie("trace-outre-mer.ts"),
  `${entete("Silhouettes des cinq départements et régions d'outre-mer, en ENCARTS de 100 × 80 (échelle propre à chacun, hors repère de la métropole).")}export const TRACE_OUTRE_MER: Readonly<Record<string, string>> = ${objet(outreMer)};\n`,
);
const taille = (o) => Buffer.byteLength(typeof o === "string" ? o : JSON.stringify(o));
console.warn(
  `contour ${taille(contour)} o · régions ${taille(regions)} o · départements ${taille(departements)} o · outre-mer ${taille(outreMer)} o`,
);
