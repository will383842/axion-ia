/**
 * Logique pure du zoom de la carte de référence (aucun DOM) : paliers, vue (translation + échelle du calque),
 * bornes douces, interpolation, regroupement par proximité à l'écran, choix des étiquettes sans chevauchement.
 * Testée seule ; l'îlot client `ZoomCarte` ne fait que la brancher sur la page.
 *
 * La vue est la transformation CSS du calque (`translate(tx, ty) scale(k)`, origine en haut à gauche), en pixels
 * du calque au repos : l'identité `{ k: 1, tx: 0, ty: 0 }` EST la vue d'ensemble, exactement.
 */
import { COURONNE_MAX, HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";

/** Les paliers de zoom : boutons, double-clic, double-toucher et crans de molette vont de l'un à l'autre. */
export const PALIERS = [1, 2, 4, 8] as const;
export type Palier = (typeof PALIERS)[number];
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 8;
/** Sous ce zoom, un geste relâché revient exactement à la vue d'ensemble. */
export const SEUIL_RETOUR = 1.05;
/** Durée d'une animation entre deux vues. */
export const DUREE_MS = 250;
/** Deux points plus proches que cela, à l'écran (pixels), forment un groupe. */
export const DISTANCE_REGROUPEMENT_PX = 40;
/** Rayon minimal de la couronne d'une même ville, en pixels. */
export const RAYON_ECLATEMENT_PX = 24;
/** Résistance d'un glissement au-delà des bornes (0 = mur, 1 = aucune borne). */
export const RESISTANCE = 0.3;
/** Pincement sous la vue d'ensemble : toléré jusque-là pendant le geste, puis retour. */
export const ZOOM_PLANCHER_GESTE = 0.8;

export interface PointZoom {
  id: string;
  /** Position réelle de la personne, dans le repère du tracé (1000 × 962). */
  x: number;
  y: number;
  /** Ville ou lieu (« 3 collaborateurs autour de Lyon », étiquette). */
  lieu: string;
  /** Ancre de la liste (`#ancre`) : le lien d'un groupe qui ne peut plus se scinder. */
  ancre?: string;
}

/** Transformation du calque. */
export interface Vue {
  k: number;
  tx: number;
  ty: number;
}

/** Taille du calque au repos, en pixels. */
export interface Calque {
  l: number;
  h: number;
}

export const IDENTITE: Vue = { k: 1, tx: 0, ty: 0 };

export const borner = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));

/** Zoom ramené dans [ZOOM_MIN ; ZOOM_MAX] ; une valeur non finie donne la vue d'ensemble. */
export const bornerZoom = (k: number): number =>
  Number.isFinite(k) ? borner(k, ZOOM_MIN, ZOOM_MAX) : ZOOM_MIN;

export const estIdentite = (v: Vue): boolean => v.k === 1 && v.tx === 0 && v.ty === 0;

/**
 * Vue ramenée dans ses bornes : le dessin zoomé couvre toujours la place qu'il occupe au repos. À ×1 il n'y a
 * donc qu'une vue possible, l'identité : la carte ne peut pas « rester de travers ».
 */
export function bornerVue(v: Vue, c: Calque): Vue {
  const k = bornerZoom(v.k);
  if (k <= ZOOM_MIN) return IDENTITE;
  const tx = Number.isFinite(v.tx) ? v.tx : 0;
  const ty = Number.isFinite(v.ty) ? v.ty : 0;
  return { k, tx: borner(tx, c.l * (1 - k), 0), ty: borner(ty, c.h * (1 - k), 0) };
}

/**
 * Vue montrée PENDANT un geste : au-delà des bornes, la carte suit le doigt avec résistance au lieu de buter
 * (elle revient dans ses bornes, animée, au relâchement).
 */
export function vueElastique(v: Vue, c: Calque): Vue {
  const k = borner(Number.isFinite(v.k) ? v.k : 1, ZOOM_PLANCHER_GESTE, ZOOM_MAX * 1.25);
  const kb = Math.max(k, 1);
  const doux = (t: number, min: number): number => {
    const b = borner(t, min, 0);
    return b + (t - b) * RESISTANCE;
  };
  return { k, tx: doux(v.tx, c.l * (1 - kb)), ty: doux(v.ty, c.h * (1 - kb)) };
}

/**
 * Passe au zoom `k` en gardant fixe le point de l'écran `ancre` (pixels, depuis le coin du calque au repos) :
 * la molette, le pincement, le double-clic zooment sous le curseur ou les doigts. Sans bornage (cf. `bornerVue`).
 */
export function zoomerSur(v: Vue, k: number, ancre: { x: number; y: number }): Vue {
  const r = k / v.k;
  return { k, tx: ancre.x - (ancre.x - v.tx) * r, ty: ancre.y - (ancre.y - v.ty) * r };
}

export const deplacer = (v: Vue, dx: number, dy: number): Vue => ({
  k: v.k,
  tx: v.tx + dx,
  ty: v.ty + dy,
});

const EPS = 0.01;

/** Palier strictement au-dessus du zoom courant (le dernier si l'on y est déjà). */
export const palierSuivant = (k: number): Palier =>
  PALIERS.find((p) => p > k + EPS) ?? PALIERS[PALIERS.length - 1]!;

/** Palier strictement en dessous du zoom courant (le premier si l'on y est déjà). */
export const palierPrecedent = (k: number): Palier =>
  [...PALIERS].reverse().find((p) => p < k - EPS) ?? PALIERS[0];

/** Palier de dessin (trame, regroupement, étiquettes) d'un zoom quelconque : le plus proche, en rapport. */
export function niveauDe(k: number): Palier {
  const z = bornerZoom(k);
  let meilleur: Palier = 1;
  for (const p of PALIERS) {
    if (Math.abs(Math.log(z / p)) < Math.abs(Math.log(z / meilleur))) meilleur = p;
  }
  return meilleur;
}

/** Amorti de fin (sortie cubique). */
export const amorti = (t: number): number => 1 - Math.pow(1 - borner(t, 0, 1), 3);

/**
 * Vue intermédiaire entre deux vues (`e` de 0 à 1, déjà amorti). Le zoom progresse en rapport constant et la
 * translation suit le zoom : le point fixe commun aux deux vues (celui sous le curseur) ne bouge pas en route.
 */
export function interpoler(a: Vue, b: Vue, e: number): Vue {
  if (e <= 0) return a;
  if (e >= 1) return b;
  const k = a.k * Math.pow(b.k / a.k, e);
  const u = Math.abs(b.k - a.k) < 1e-6 ? e : (k - a.k) / (b.k - a.k);
  return { k, tx: a.tx + (b.tx - a.tx) * u, ty: a.ty + (b.ty - a.ty) * u };
}

/** Pixels du calque au repos par unité du tracé. */
export const pxParUnite = (c: Calque): number => (c.l > 0 ? c.l / LARGEUR_CARTE : 1);

/** Position du tracé → pixels du calque au repos. */
export const enPixels = (p: { x: number; y: number }, c: Calque): { x: number; y: number } => ({
  x: (p.x / LARGEUR_CARTE) * c.l,
  y: (p.y / HAUTEUR_CARTE) * c.h,
});

/**
 * Vue qui cadre des points avec une marge (un quart de la place de chaque côté au plus serré), au palier le plus
 * fort qui les contient tous, et au moins au palier `auMoins`. Points confondus : zoom maximal sur eux.
 */
export function vueSurPoints(
  points: ReadonlyArray<{ x: number; y: number }>,
  c: Calque,
  auMoins: number = ZOOM_MIN,
): Vue {
  if (points.length === 0 || c.l <= 0 || c.h <= 0) return IDENTITE;
  const px = points.map((p) => enPixels(p, c));
  const xs = px.map((p) => p.x);
  const ys = px.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const libre = Math.min(
    x1 - x0 > 0 ? (c.l * 0.5) / (x1 - x0) : Infinity,
    y1 - y0 > 0 ? (c.h * 0.5) / (y1 - y0) : Infinity,
  );
  const contenu = [...PALIERS].reverse().find((p) => p <= libre) ?? ZOOM_MIN;
  const k = bornerZoom(Math.max(contenu, auMoins));
  return bornerVue({ k, tx: c.l / 2 - ((x0 + x1) / 2) * k, ty: c.h / 2 - ((y0 + y1) / 2) * k }, c);
}

export interface Groupe {
  /** Clé stable : les identifiants triés (deux paliers qui donnent le même groupe donnent la même clé). */
  cle: string;
  ids: ReadonlyArray<string>;
  /** Centre du groupe, repère du tracé. */
  x: number;
  y: number;
  /** Lieu le plus représenté du groupe. */
  lieu: string;
  ancre?: string;
  /** Tous les membres sont au même endroit (une même ville) : la distance ne les séparera jamais. */
  confondus: boolean;
}

const memePlace = (a: { x: number; y: number }, b: { x: number; y: number }): boolean =>
  Math.abs(a.x - b.x) < 0.05 && Math.abs(a.y - b.y) < 0.05;

function lieuPrincipal(pts: ReadonlyArray<PointZoom>): PointZoom {
  const compte = new Map<string, number>();
  for (const p of pts) compte.set(p.lieu, (compte.get(p.lieu) ?? 0) + 1);
  let meilleur = pts[0]!;
  for (const p of pts) {
    if ((compte.get(p.lieu) ?? 0) > (compte.get(meilleur.lieu) ?? 0)) meilleur = p;
  }
  return meilleur;
}

/** Rayon (pixels) de la place que prend un groupe à l'écran : une cible de 44 px, ou sa couronne. */
function emprise(n: number, confondus: boolean): number {
  return confondus && n > 1 && n <= COURONNE_MAX ? rayonCouronne(n) + 24 : 22;
}

/**
 * Regroupe par proximité À L'ÉCRAN au zoom `k` : distance en pixels entre positions réelles. Un groupe d'un seul
 * point est un point isolé. Deux groupes dont les dessins se recouvriraient (une couronne est plus large qu'un
 * point) sont fusionnés. Déterministe (ordre d'entrée) ; calculé une fois par palier, jamais par image.
 */
export function regrouper(
  points: ReadonlyArray<PointZoom>,
  k: number,
  pxUnite: number,
  distancePx: number = DISTANCE_REGROUPEMENT_PX,
): Groupe[] {
  const echelle = (pxUnite > 0 ? pxUnite : 1) * bornerZoom(k);
  type Lot = { pts: PointZoom[]; x: number; y: number };
  const centrer = (g: Lot) => {
    g.x = g.pts.reduce((s, q) => s + q.x, 0) / g.pts.length;
    g.y = g.pts.reduce((s, q) => s + q.y, 0) / g.pts.length;
  };
  const confondus = (g: Lot) => g.pts.every((q) => memePlace(q, g.pts[0]!));
  const lots: Lot[] = [];
  for (const p of points) {
    const g = lots.find((c) => Math.hypot(c.x - p.x, c.y - p.y) * echelle <= distancePx);
    if (g) {
      g.pts.push(p);
      centrer(g);
    } else lots.push({ pts: [p], x: p.x, y: p.y });
  }
  // Fusion des groupes qui se recouvriraient, jusqu'à stabilité.
  for (let encore = true; encore;) {
    encore = false;
    for (let i = 0; i < lots.length && !encore; i++) {
      for (let j = i + 1; j < lots.length && !encore; j++) {
        const [a, b] = [lots[i]!, lots[j]!];
        const seuil = Math.max(
          distancePx,
          emprise(a.pts.length, confondus(a)) + emprise(b.pts.length, confondus(b)) - 6,
        );
        if (Math.hypot(a.x - b.x, a.y - b.y) * echelle <= seuil) {
          a.pts.push(...b.pts);
          centrer(a);
          lots.splice(j, 1);
          encore = true;
        }
      }
    }
  }
  return lots.map((g) => {
    const tete = lieuPrincipal(g.pts);
    return {
      cle: g.pts
        .map((q) => q.id)
        .sort()
        .join("|"),
      ids: g.pts.map((q) => q.id),
      x: g.x,
      y: g.y,
      lieu: tete.lieu,
      ...(tete.ancre ? { ancre: tete.ancre } : {}),
      confondus: confondus(g),
    };
  });
}

/**
 * Ce que devient un groupe à l'écran :
 * - `point` : une personne seule ;
 * - `couronne` : jusqu'à six personnes d'une même ville (ou, au zoom maximal, de villes que rien ne sépare
 *   plus), écartées en cercle : chacune garde son point ;
 * - `pastille` : un nombre ; un clic cadre ses membres, ou ouvre la liste quand plus rien ne peut les séparer.
 */
export type Figure = "point" | "couronne" | "pastille";

export function figureDe(g: Pick<Groupe, "ids" | "confondus">, k: number = ZOOM_MIN): Figure {
  if (g.ids.length === 1) return "point";
  if (g.ids.length > COURONNE_MAX) return "pastille";
  // Une même ville, ou des villes que même le zoom maximal ne sépare pas : chacun garde son point, en cercle.
  return g.confondus || k >= ZOOM_MAX - EPS ? "couronne" : "pastille";
}

/** Une pastille ne se scinde plus : au zoom maximal, ou quand ses membres sont confondus. Elle mène à la liste. */
export const pastilleEstLien = (g: Pick<Groupe, "confondus">, k: number): boolean =>
  g.confondus || k >= ZOOM_MAX - EPS;

/**
 * Rayon de la couronne (pixels) pour `n` personnes d'une même ville : au moins `RAYON_ECLATEMENT_PX`, et assez
 * grand pour que deux voisines (cibles de 44 px) se touchent à peine.
 */
export function rayonCouronne(n: number): number {
  if (n < 2) return 0;
  const voisines = 2 * Math.sin(Math.PI / n);
  return Math.max(RAYON_ECLATEMENT_PX, Math.ceil(34 / voisines));
}

/** Décalages (pixels à l'écran, constants quel que soit le zoom) des `n` points d'une couronne ; le premier au nord. */
export function decalagesCouronne(n: number): { x: number; y: number }[] {
  if (n < 2) return [{ x: 0, y: 0 }];
  const r = rayonCouronne(n);
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return { x: Math.round(r * Math.cos(a)), y: Math.round(r * Math.sin(a)) };
  });
}

/** Rayon dessiné d'une marque de personne, d'un « +N » de la vue d'ensemble et d'une pastille de zoom (pixels). */
export const RAYON_MARQUE_PX = 13;
export const RAYON_PLUS_PX = 19;
export const RAYON_PASTILLE_PX = 22;
/** Demi-cible du siège (44 px) : aucun autre dessin n'y entre, il reste visible et facile à toucher. */
export const RAYON_SIEGE_PX = 22;

/** Diamètre (pixels) de l'anneau d'une couronne : ses points et une marge, sans plus. */
export const diametreCouronne = (n: number): number => 2 * rayonCouronne(n) + 36;

export interface Disque {
  /** Centre et rayon, en pixels à l'écran. */
  x: number;
  y: number;
  r: number;
}

/**
 * Décalages (pixels à l'écran) qui dégagent le siège et séparent les dessins qui se recouvrent. Le siège ne bouge
 * jamais ; les autres s'écartent juste assez, dans leur direction d'origine (vers l'est s'ils sont exactement
 * dessus). Un dessin que rien ne gêne garde sa vraie place. Déterministe.
 */
export function ecarter(
  disques: ReadonlyArray<Disque>,
  siege: { x: number; y: number } | null,
): { x: number; y: number }[] {
  const p = disques.map((d) => ({ ...d }));
  for (let tour = 0; tour < 60; tour++) {
    let bouge = false;
    for (let i = 0; i < p.length; i++) {
      for (let j = i + 1; j < p.length; j++) {
        const [a, b] = [p[i]!, p[j]!];
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const d = Math.hypot(dx, dy);
        const manque = a.r + b.r - d;
        if (manque <= 0.25) continue;
        bouge = true;
        const [ux, uy] = d > 0.5 ? [dx / d, dy / d] : [1, 0];
        a.x -= (ux * manque) / 2;
        a.y -= (uy * manque) / 2;
        b.x += (ux * manque) / 2;
        b.y += (uy * manque) / 2;
      }
    }
    // Le siège en dernier : c'est sa place qui est garantie.
    if (siege) {
      for (const a of p) {
        const [dx, dy] = [a.x - siege.x, a.y - siege.y];
        const d = Math.hypot(dx, dy);
        const manque = a.r + RAYON_SIEGE_PX - d;
        if (manque <= 0.25) continue;
        bouge = true;
        const [ux, uy] = d > 0.5 ? [dx / d, dy / d] : [1, 0];
        a.x += ux * manque;
        a.y += uy * manque;
      }
    }
    if (!bouge) break;
  }
  return p.map((a, i) => ({
    x: Math.round(a.x - disques[i]!.x),
    y: Math.round(a.y - disques[i]!.y),
  }));
}

/** Rayon (unités du tracé) autour d'un point dans lequel on compte ses voisins pour trouver la zone la plus fournie. */
const RAYON_FOYER = 110;

/**
 * Où zoomer avec le bouton « + » : le centre de la zone qui a le plus de points parmi ceux que l'on voit ; à
 * égalité, la plus proche du siège ; sans personne, le siège ; sinon `null` (le centre de la vue).
 */
export function foyer(
  points: ReadonlyArray<{ x: number; y: number }>,
  siege: { x: number; y: number } | null,
): { x: number; y: number } | null {
  let meilleur: { x: number; y: number }[] = [];
  let distance = Infinity;
  for (const p of points) {
    const voisins = points.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) <= RAYON_FOYER);
    const d = siege ? Math.hypot(p.x - siege.x, p.y - siege.y) : 0;
    if (voisins.length > meilleur.length || (voisins.length === meilleur.length && d < distance)) {
      meilleur = voisins;
      distance = d;
    }
  }
  if (meilleur.length === 0) return siege;
  return {
    x: meilleur.reduce((s, p) => s + p.x, 0) / meilleur.length,
    y: meilleur.reduce((s, p) => s + p.y, 0) / meilleur.length,
  };
}

/** Annonce d'un groupe : « 3 collaborateurs autour de Lyon ». */
export const libellePastille = (n: number, lieu: string): string =>
  `${n} collaborateur${n > 1 ? "s" : ""}${lieu ? ` autour de ${lieu}` : ""}`;

/** Indicateur de niveau : « ×1 », « ×2 », « ×2,5 ». */
export function libelleNiveau(k: number): string {
  const z = Math.round(bornerZoom(k) * 10) / 10;
  return `×${Number.isInteger(z) ? z : z.toFixed(1).replace(".", ",")}`;
}

export interface Rect {
  x: number;
  y: number;
  l: number;
  h: number;
}

const seCroisent = (a: Rect, b: Rect, marge: number): boolean =>
  a.x < b.x + b.l + marge &&
  b.x < a.x + a.l + marge &&
  a.y < b.y + b.h + marge &&
  b.y < a.y + a.h + marge;

export interface CandidatEtiquette {
  id: string;
  /** Importance : la plus forte gagne sa place. */
  poids: number;
  /** Palier à partir duquel le nom peut s'afficher (1 : toujours ; 2 : grandes villes ; 4 : toutes). */
  palier: Palier;
  rect: Rect;
}

/** Les candidats du palier `niveau`, du plus important au moins important (à égalité : ordre d'entrée). */
export function ordonnerEtiquettes<T extends Pick<CandidatEtiquette, "poids" | "palier">>(
  candidats: ReadonlyArray<T>,
  niveau: number,
): T[] {
  return candidats
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => c.palier <= niveau)
    .sort((a, b) => b.c.poids - a.c.poids || a.i - b.i)
    .map(({ c }) => c);
}

/** La place est-elle libre : tout entière dans le cadre, et sans recouvrir une place déjà prise ? */
export function placeLibre(r: Rect, prises: ReadonlyArray<Rect>, cadre: Rect, marge = 4): boolean {
  if (r.l <= 0 || r.h <= 0) return false;
  const dedans =
    r.x >= cadre.x &&
    r.y >= cadre.y &&
    r.x + r.l <= cadre.x + cadre.l &&
    r.y + r.h <= cadre.y + cadre.h;
  return dedans && !prises.some((s) => seCroisent(s, r, marge));
}

/**
 * Les noms à montrer au palier `niveau`, sans chevauchement : on sert les plus importants d'abord, et un nom qui
 * recouvrirait un nom déjà servi (ou sortirait du cadre) est masqué. Les `obstacles` (les commandes de zoom) sont
 * pris d'office : aucun nom ne passe dessous.
 */
export function choisirEtiquettes(
  candidats: ReadonlyArray<CandidatEtiquette>,
  niveau: number,
  cadre: Rect,
  obstacles: ReadonlyArray<Rect> = [],
  marge = 4,
): Set<string> {
  const prises: Rect[] = [...obstacles];
  const montres = new Set<string>();
  for (const c of ordonnerEtiquettes(candidats, niveau)) {
    if (!placeLibre(c.rect, prises, cadre, marge)) continue;
    prises.push(c.rect);
    montres.add(c.id);
  }
  return montres;
}

/**
 * Palier d'apparition d'un nom de ville. Le siège : toujours. Sur un grand écran, tous les noms sont candidats dès
 * la vue d'ensemble (le tri sans chevauchement fait le reste). Sur un petit écran : les grandes villes (les plus
 * fournies en personnes) à ×2, toutes celles qui ont un point à ×4.
 */
export function palierEtiquette(o: { siege?: boolean; grande: boolean; etroit: boolean }): Palier {
  if (o.siege) return 1;
  if (!o.etroit) return o.grande ? 1 : 2;
  return o.grande ? 2 : 4;
}
