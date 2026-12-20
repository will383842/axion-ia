/**
 * Zoom sur UN département (fiche collaborateur, supports réseaux) : le contour est CALCULÉ à partir du tracé unique
 * du socle (`trace-departements.ts`), jamais redessiné ailleurs. Le tracé est recadré dans une boîte dont le grand
 * côté vaut 200 unités ; `pointDansContour` y place un point (lat, lon) avec la même projection que la carte de France.
 * Module PUR, calculé une fois par processus, 96 départements métropolitains (aucun contour pour l'outre-mer).
 */
import { projeter } from "../equipe/geo";
import { TRACE_DEPARTEMENTS } from "./trace-departements";

export interface ContourDepartement {
  /** Tracé SVG (coordonnées absolues, 0 à `w` × 0 à `h`). */
  readonly p: string;
  readonly w: number;
  readonly h: number;
  /** Échelle (repère de la carte → unités du zoom) et origine du cadre dans le repère de la carte. */
  readonly s: number;
  readonly x0: number;
  readonly y0: number;
}

const CADRE = 200;

/** Anneaux (points absolus du repère de la carte) d'un tracé « M x y l dx dy … z ». */
function anneaux(d: string): Array<Array<[number, number]>> {
  const res: Array<Array<[number, number]>> = [];
  for (const m of d.matchAll(/M(-?[\d.]+) (-?[\d.]+)l([^z]*)z/g)) {
    let x = Number(m[1]);
    let y = Number(m[2]);
    const pts: Array<[number, number]> = [[x, y]];
    const nombres = (m[3] ?? "").replace(/-/g, " -").trim().split(/\s+/).map(Number);
    for (let i = 0; i + 1 < nombres.length; i += 2) {
      x += nombres[i]!;
      y += nombres[i + 1]!;
      pts.push([x, y]);
    }
    res.push(pts);
  }
  return res;
}

function contour(d: string): ContourDepartement {
  const rings = anneaux(d);
  const tous = rings.flat();
  const minX = Math.min(...tous.map((p) => p[0]));
  const minY = Math.min(...tous.map((p) => p[1]));
  const maxX = Math.max(...tous.map((p) => p[0]));
  const maxY = Math.max(...tous.map((p) => p[1]));
  const s = CADRE / Math.max(maxX - minX, maxY - minY);
  const p = rings
    .map(
      (r) =>
        `${r.map(([x, y], i) => `${i === 0 ? "M" : "L"}${Math.round((x - minX) * s)} ${Math.round((y - minY) * s)}`).join("")}Z`,
    )
    .join("");
  return {
    p,
    w: Math.round((maxX - minX) * s),
    h: Math.round((maxY - minY) * s),
    s,
    x0: minX,
    y0: minY,
  };
}

export const CONTOURS_DEPARTEMENTS: Readonly<Record<string, ContourDepartement>> =
  Object.fromEntries(Object.entries(TRACE_DEPARTEMENTS).map(([c, d]) => [c, contour(d)]));

/** Point (lat, lon) dans le repère du contour d'un département ; `null` si le département est inconnu. */
export function pointDansContour(
  code: string,
  lat: number,
  lon: number,
): { x: number; y: number } | null {
  const c = CONTOURS_DEPARTEMENTS[code];
  const p = projeter(lat, lon);
  if (!c || !p) return null;
  return { x: Math.round((p.x - c.x0) * c.s), y: Math.round((p.y - c.y0) * c.s) };
}
