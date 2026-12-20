import { DEPARTEMENTS_REF } from "../carte-france/referentiel";
import { slugifier } from "./regles";
import type { Coordonnees, Lieu } from "./types";

/**
 * Chefs-lieux de département (lat, lon) : repli quand la ville est inconnue.
 * Table statique, sans nom de ville : seules les coordonnées comptent.
 */
const CHEFS_LIEUX: Readonly<Record<string, readonly [number, number]>> = Object.fromEntries(
  DEPARTEMENTS_REF.map((d) => [d.code, d.chefLieu]),
);

/** Ville connue d'un jeu de données (forme réduite de `VilleData`). */
export interface VilleConnue {
  nameFr: string;
  departement: string;
  geo: { lat: number; lon: number };
}

function codeDepartement(brut: string | null | undefined): string | null {
  const c = (brut ?? "").trim().toUpperCase();
  if (!c) return null;
  const code = /^\d$/.test(c) ? `0${c}` : c;
  return code in CHEFS_LIEUX ? code : null;
}

/**
 * Coordonnées d'un lieu : la ville si elle figure dans `villes` (même
 * département quand il est connu), sinon le chef-lieu du département, sinon
 * `null`. Jamais d'adresse : la précision s'arrête à la ville.
 */
export function coordonneesDe(
  lieu: Lieu,
  villes: ReadonlyArray<VilleConnue> = [],
): Coordonnees | null {
  const dep = codeDepartement(lieu.departement);
  // Un département renseigné mais inconnu : on ne devine pas (homonymes).
  if (dep === null && (lieu.departement ?? "").trim() !== "") return null;
  const cle = slugifier(lieu.ville);
  if (cle) {
    const candidates = villes.filter(
      (v) => slugifier(v.nameFr) === cle && (dep === null || v.departement.toUpperCase() === dep),
    );
    // Sans département, des homonymes de départements différents : on ne devine pas.
    const ambigu = new Set(candidates.map((v) => v.departement)).size > 1;
    const trouvee = ambigu ? undefined : candidates[0];
    if (trouvee) return { lat: trouvee.geo.lat, lon: trouvee.geo.lon, precision: "ville" };
  }
  const chefLieu = dep ? CHEFS_LIEUX[dep] : undefined;
  if (chefLieu) return { lat: chefLieu[0], lon: chefLieu[1], precision: "departement" };
  return null;
}

/* ---------- Projection vers le SVG de la carte ---------- */

const RAD = Math.PI / 180;
const PHI1 = 44 * RAD;
const PHI2 = 49 * RAD;
const PHI0 = 46.5 * RAD;
const LAMBDA0 = 3 * RAD;

// Conique conforme de Lambert (sphère) calée sur la France métropolitaine.
const N =
  Math.log(Math.cos(PHI1) / Math.cos(PHI2)) /
  Math.log(Math.tan(Math.PI / 4 + PHI2 / 2) / Math.tan(Math.PI / 4 + PHI1 / 2));
const F = (Math.cos(PHI1) * Math.tan(Math.PI / 4 + PHI1 / 2) ** N) / N;
const rho = (phi: number) => F / Math.tan(Math.PI / 4 + phi / 2) ** N;
const RHO0 = rho(PHI0);

function conique(lat: number, lon: number): { x: number; y: number } {
  const r = rho(lat * RAD);
  const theta = N * (lon * RAD - LAMBDA0);
  return { x: r * Math.sin(theta), y: RHO0 - r * Math.cos(theta) };
}

/** Points extrêmes de la France métropolitaine (Corse comprise) : calage du cadre. */
const EXTREMES: ReadonlyArray<readonly [number, number]> = [
  [51.09, 2.54],
  [48.41, -4.79],
  [43.79, 7.52],
  [43.37, -1.78],
  [48.97, 8.23],
  [41.36, 9.16],
  [43.0, 9.55],
  [47.1, -2.3],
  [49.7, -1.9],
  [42.43, 3.17],
];
const MARGE = 0.03;

const bornes = (() => {
  const pts = EXTREMES.map(([lat, lon]) => conique(lat, lon));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const marge = (maxX - minX) * MARGE;
  return { minX: minX - marge, maxX: maxX + marge, minY: minY - marge, maxY: maxY + marge };
})();

/** Largeur du repère de la carte (viewBox). */
export const LARGEUR_CARTE = 1000;
const ECHELLE = LARGEUR_CARTE / (bornes.maxX - bornes.minX);
/** Hauteur du repère de la carte (viewBox), arrondie. */
export const HAUTEUR_CARTE = Math.round((bornes.maxY - bornes.minY) * ECHELLE);

export interface PointCarte {
  x: number;
  y: number;
}

/** Vrai si le point tombe dans le cadre de la France métropolitaine. */
export function estMetropole(lat: number, lon: number): boolean {
  return lat >= 41.2 && lat <= 51.2 && lon >= -5.3 && lon <= 9.8;
}

/**
 * Projette (lat, lon) dans le repère 0..LARGEUR_CARTE × 0..HAUTEUR_CARTE.
 * `null` hors France métropolitaine (outre-mer : encart à part) ou si la
 * valeur n'est pas finie. Résultat arrondi au dixième.
 */
export function projeter(lat: number, lon: number): PointCarte | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !estMetropole(lat, lon)) return null;
  const p = conique(lat, lon);
  const x = (p.x - bornes.minX) * ECHELLE;
  const y = (bornes.maxY - p.y) * ECHELLE;
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
}

/** Position sur la carte d'un lieu. Williams n'a pas de point : l'appelant ne l'appelle pas pour lui. */
export function positionSurCarte(
  lieu: Lieu,
  villes: ReadonlyArray<VilleConnue> = [],
): PointCarte | null {
  const c = coordonneesDe(lieu, villes);
  return c ? projeter(c.lat, c.lon) : null;
}

/** Collaborateurs par ville au-delà de ce nombre : un seul point « +N ». */
export const COURONNE_MAX = 6;

/**
 * Décalages d'une couronne autour d'un point partagé par `n` personnes.
 * 1 → [(0,0)] ; 2 à COURONNE_MAX → points régulièrement répartis, le premier
 * au nord ; au-delà → `null` (un point « +N »).
 */
export function decalagesCouronne(n: number, rayon = 16): PointCarte[] | null {
  if (!Number.isInteger(n) || n < 1 || n > COURONNE_MAX) return null;
  if (n === 1) return [{ x: 0, y: 0 }];
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return {
      x: Math.round(rayon * Math.cos(a) * 10) / 10 || 0,
      y: Math.round(rayon * Math.sin(a) * 10) / 10 || 0,
    };
  });
}
