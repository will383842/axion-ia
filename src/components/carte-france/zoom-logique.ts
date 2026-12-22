/**
 * Logique pure du zoom de la carte (aucun DOM) : bornes, vue (`viewBox`), regroupement par proximité à l'écran.
 * Testée seule ; l'îlot client `ZoomCarte` ne fait que la brancher sur la page.
 */
import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 6;
/** Au-delà de ce zoom, des personnes d'une même ville sont écartées en couronne (sinon elles se superposent). */
export const ZOOM_DETAIL = 3;
/** Deux points plus proches que cela, à l'écran (pixels), forment une pastille. */
export const DISTANCE_REGROUPEMENT_PX = 36;
/** Rayon de la couronne d'une même ville, en pixels. */
export const RAYON_ECLATEMENT_PX = 24;

export interface PointZoom {
  id: string;
  x: number;
  y: number;
  /** Ville ou lieu (pour « 3 collaborateurs autour de Lyon »). */
  lieu: string;
  /** Ancre de la liste de la ville (`#ancre`) : le lien de repli d'une pastille qui ne peut plus se scinder. */
  ancre?: string;
}

/** Vue : centre (repère du tracé) et zoom. */
export interface Vue {
  cx: number;
  cy: number;
  zoom: number;
}

export interface BoiteVue {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const VUE_ENSEMBLE: Vue = { cx: LARGEUR_CARTE / 2, cy: HAUTEUR_CARTE / 2, zoom: 1 };

export const borner = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));

/** Zoom ramené dans [ZOOM_MIN ; ZOOM_MAX] ; une valeur non finie donne la vue d'ensemble. */
export const bornerZoom = (z: number): number =>
  Number.isFinite(z) ? borner(z, ZOOM_MIN, ZOOM_MAX) : ZOOM_MIN;

/** Vue ramenée dans les bornes : le cadre ne sort jamais du tracé. */
export function bornerVue(v: Vue): Vue {
  const zoom = bornerZoom(v.zoom);
  const w = LARGEUR_CARTE / zoom;
  const h = HAUTEUR_CARTE / zoom;
  return {
    zoom,
    cx: borner(Number.isFinite(v.cx) ? v.cx : VUE_ENSEMBLE.cx, w / 2, LARGEUR_CARTE - w / 2),
    cy: borner(Number.isFinite(v.cy) ? v.cy : VUE_ENSEMBLE.cy, h / 2, HAUTEUR_CARTE - h / 2),
  };
}

export function boiteDe(v: Vue): BoiteVue {
  const b = bornerVue(v);
  const w = LARGEUR_CARTE / b.zoom;
  const h = HAUTEUR_CARTE / b.zoom;
  return { x: b.cx - w / 2, y: b.cy - h / 2, w, h };
}

/** Valeur de l'attribut `viewBox`. */
export const viewBoxDe = (v: Vue): string => {
  const b = boiteDe(v);
  return `${b.x.toFixed(2)} ${b.y.toFixed(2)} ${b.w.toFixed(2)} ${b.h.toFixed(2)}`;
};

/**
 * Change le zoom par un facteur en gardant fixe le point du tracé sous `ancre` (fractions 0..1 du cadre,
 * le centre par défaut) : la molette et le pincement zooment sous le doigt.
 */
export function zoomerPar(
  v: Vue,
  facteur: number,
  ancre: { fx: number; fy: number } = { fx: 0.5, fy: 0.5 },
): Vue {
  const avant = boiteDe(v);
  const zoom = bornerZoom(bornerVue(v).zoom * facteur);
  const px = avant.x + ancre.fx * avant.w;
  const py = avant.y + ancre.fy * avant.h;
  const w = LARGEUR_CARTE / zoom;
  const h = HAUTEUR_CARTE / zoom;
  return bornerVue({ zoom, cx: px - ancre.fx * w + w / 2, cy: py - ancre.fy * h + h / 2 });
}

/** Déplace la vue d'un nombre d'unités du tracé. */
export const deplacer = (v: Vue, dx: number, dy: number): Vue =>
  bornerVue({ ...v, cx: v.cx + dx, cy: v.cy + dy });

/** Vue qui cadre un groupe de points (zoom plafonné) ; points confondus : zoom de détail. */
export function vueSurGroupe(points: ReadonlyArray<{ x: number; y: number }>): Vue {
  if (points.length === 0) return VUE_ENSEMBLE;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const etendue = Math.max((x1 - x0) / LARGEUR_CARTE, (y1 - y0) / HAUTEUR_CARTE);
  // Un tiers de marge autour du groupe ; confondus : le détail suffit à les écarter.
  const zoom = etendue === 0 ? ZOOM_DETAIL + 1 : 0.7 / etendue;
  return bornerVue({ zoom, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
}

export interface Groupe {
  /** Clé stable (premier identifiant). */
  cle: string;
  ids: ReadonlyArray<string>;
  x: number;
  y: number;
  lieu: string;
  ancre?: string;
}

/**
 * Rayon de la couronne (pixels) pour `n` personnes d'une même ville : au moins `RAYON_ECLATEMENT_PX`, et assez
 * grand pour que deux voisines soient plus éloignées que le seuil de regroupement (sinon elles se regroupent).
 */
export function rayonCouronne(n: number): number {
  if (n < 2) return 0;
  const voisines = 2 * Math.sin(Math.PI / n);
  return Math.max(RAYON_ECLATEMENT_PX, Math.ceil((1.25 * DISTANCE_REGROUPEMENT_PX) / voisines));
}

/**
 * Écarte, à fort zoom, les points exactement superposés (même ville) en couronne autour de leur position,
 * à rayon constant en pixels. Sous `ZOOM_DETAIL` : positions inchangées.
 */
export function eclater(
  points: ReadonlyArray<PointZoom>,
  zoom: number,
  largeurPx: number,
): PointZoom[] {
  if (zoom < ZOOM_DETAIL || largeurPx <= 0) return points.map((p) => ({ ...p }));
  const unite = LARGEUR_CARTE / zoom / largeurPx; // unités du tracé par pixel
  const parPlace = new Map<string, PointZoom[]>();
  for (const p of points) {
    const cle = `${p.x.toFixed(1)}|${p.y.toFixed(1)}`;
    parPlace.set(cle, [...(parPlace.get(cle) ?? []), p]);
  }
  return points.map((p) => {
    const cle = `${p.x.toFixed(1)}|${p.y.toFixed(1)}`;
    const lot = parPlace.get(cle) ?? [p];
    if (lot.length < 2) return { ...p };
    const rang = lot.indexOf(p);
    const angle = (2 * Math.PI * rang) / lot.length - Math.PI / 2;
    const rayon = rayonCouronne(lot.length) * unite;
    return {
      ...p,
      x: p.x + Math.cos(angle) * rayon,
      y: p.y + Math.sin(angle) * rayon,
    };
  });
}

/**
 * Regroupe par proximité À L'ÉCRAN : distance en pixels à l'échelle de la vue. Un groupe d'un seul point est un
 * point isolé. Déterministe (ordre d'entrée), recalculé à chaque changement de vue.
 */
export function regrouper(
  points: ReadonlyArray<PointZoom>,
  zoom: number,
  largeurPx: number,
  distancePx: number = DISTANCE_REGROUPEMENT_PX,
): Groupe[] {
  const pxParUnite = largeurPx > 0 ? (largeurPx * bornerZoom(zoom)) / LARGEUR_CARTE : 1;
  const seuil = distancePx / pxParUnite;
  const groupes: { pts: PointZoom[]; x: number; y: number }[] = [];
  for (const p of eclater(points, zoom, largeurPx)) {
    const g = groupes.find((c) => Math.hypot(c.x - p.x, c.y - p.y) <= seuil);
    if (g) {
      g.pts.push(p);
      g.x = g.pts.reduce((s, q) => s + q.x, 0) / g.pts.length;
      g.y = g.pts.reduce((s, q) => s + q.y, 0) / g.pts.length;
    } else groupes.push({ pts: [p], x: p.x, y: p.y });
  }
  return groupes.map((g) => ({
    cle: g.pts[0]!.id,
    ids: g.pts.map((q) => q.id),
    x: g.x,
    y: g.y,
    lieu: g.pts[0]!.lieu,
    ...(g.pts[0]!.ancre ? { ancre: g.pts[0]!.ancre } : {}),
  }));
}

/**
 * Une pastille ne peut plus se scinder quand ses membres sont confondus (même position, pas encore écartés en
 * couronne) ou que le zoom est au maximum : elle devient alors un lien vers la liste de la ville.
 */
export function pastilleEstLien(
  membres: ReadonlyArray<{ x: number; y: number }>,
  zoom: number,
): boolean {
  if (zoom >= ZOOM_MAX - 0.001) return true;
  if (zoom >= ZOOM_DETAIL || membres.length < 2) return false;
  const [m0, ...reste] = membres;
  return reste.every(
    (m) => m.x.toFixed(1) === m0!.x.toFixed(1) && m.y.toFixed(1) === m0!.y.toFixed(1),
  );
}

/** Annonce d'une pastille : « 3 collaborateurs autour de Lyon ». */
export const libellePastille = (n: number, lieu: string): string =>
  `${n} collaborateur${n > 1 ? "s" : ""}${lieu ? ` autour de ${lieu}` : ""}`;

/** Une position du tracé → pour cent du cadre, dans la vue courante. */
export function enPourCent(x: number, y: number, v: Vue): { left: number; top: number } {
  const b = boiteDe(v);
  return { left: ((x - b.x) / b.w) * 100, top: ((y - b.y) / b.h) * 100 };
}

/** Le point est-il dans le cadre (marge en pour cent) ? */
export const visible = (p: { left: number; top: number }, marge = 4): boolean =>
  p.left >= -marge && p.left <= 100 + marge && p.top >= -marge && p.top <= 100 + marge;
