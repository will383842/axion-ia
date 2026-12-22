/**
 * Logique pure du zoom de la carte de référence (aucun DOM) : paliers, vue (`translate` + `scale` d'un calque),
 * bornes, cadrage, regroupement des personnes à l'écran, placement des noms de villes sans chevauchement.
 * Testée seule ; l'îlot client `ZoomCarte` ne fait que la brancher sur la page.
 *
 * Repères :
 * - « unités du tracé » : le repère de `projeter()` (1000 × 962), celui des points et du dessin ;
 * - « pixels du calque » : le calque au repos, en pixels CSS (`pxParUnite = largeur du calque / 1000`) ;
 * - la vue `{ z, tx, ty }` est la transformation écrite sur le calque : `translate(tx, ty) scale(z)`,
 *   origine en haut à gauche. La vue d'ensemble est exactement l'identité.
 */
import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe/geo";

/** Les quatre paliers du zoom : boutons, double-clic, molette. */
export const PALIERS = [1, 2, 4, 8] as const;
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 8;
/** Sous ce zoom, la vue revient exactement à la vue d'ensemble (jamais de « presque dézoomé »). */
export const SEUIL_RETOUR = 1.05;
/** Durée d'un changement de palier. */
export const DUREE_ANIMATION_MS = 250;
/** Pendant un pincement, le zoom peut dépasser un peu les bornes ; il y revient au lâcher. */
export const ZOOM_SOUPLE_MIN = 0.8;
export const ZOOM_SOUPLE_MAX = 9.5;
/** Au-delà de ce nombre de personnes, un groupe est une pastille chiffrée (en dessous : une couronne de points). */
export const COURONNE_MAX_ZOOM = 6;

export interface PointZoom {
  id: string;
  x: number;
  y: number;
  /** Ville ou lieu (pour « 3 collaborateurs autour de Lyon »). */
  lieu: string;
  /** Ancre de la liste de la ville (`#ancre`) : le lien d'une pastille qui ne peut plus se scinder. */
  ancre?: string;
}

/** Nom de ville à afficher quand on zoome. */
export interface EtiquetteVille {
  id: string;
  nom: string;
  x: number;
  y: number;
  /** `siege` : toujours nommé ; `grande` : grande ville, nommée d'abord ; `ville` : autre ville d'un repère. */
  genre: "siege" | "grande" | "ville";
  /** La ville porte un repère (personne, groupe, région) : elle peut être nommée dès que la place existe. */
  avecPoint?: boolean;
  /** Départage à genre égal (population, nombre de personnes) : le plus grand passe d'abord. */
  poids?: number;
}

export interface Vue {
  z: number;
  tx: number;
  ty: number;
}

export const VUE_ENSEMBLE: Vue = { z: 1, tx: 0, ty: 0 };

/** Mesures de la carte à l'écran : le calque au repos (`l` × `h`), posé en (`x0`, `y0`) dans la zone (`L` × `H`). */
export interface Geometrie {
  l: number;
  h: number;
  x0: number;
  y0: number;
  L: number;
  H: number;
}

export const borner = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));

const fini = (v: number, repli: number): number => (Number.isFinite(v) ? v : repli);

/** Zoom ramené dans [1 ; 8] ; une valeur non finie donne la vue d'ensemble. */
export const bornerZoom = (z: number): number =>
  Number.isFinite(z) ? borner(z, ZOOM_MIN, ZOOM_MAX) : ZOOM_MIN;

export const estVueEnsemble = (v: Vue): boolean => v.z === 1 && v.tx === 0 && v.ty === 0;

/** Pixels du calque par unité du tracé. */
export const pxParUnite = (g: Geometrie): number => (g.l > 0 ? g.l / LARGEUR_CARTE : 1);

/** Valeur de `transform` ; l'identité s'écrit « aucune transformation » (rendu net, rien de composité). */
export const transformDe = (v: Vue): string =>
  estVueEnsemble(v)
    ? "none"
    : `translate(${v.tx.toFixed(2)}px, ${v.ty.toFixed(2)}px) scale(${v.z.toFixed(4)})`;

/**
 * Jeu laissé autour du tracé, en pixels : nul en vue d'ensemble, il grandit avec le zoom pour qu'une ville du
 * bord (Brest, Strasbourg, Nice) puisse venir vers le milieu de la carte.
 */
const jeu = (z: number, taille: number): number => borner(0.3 * (z - 1), 0, 0.35) * taille;

function bornerPosition(v: Vue, g: Geometrie): Vue {
  const mx = jeu(v.z, g.l);
  const my = jeu(v.z, g.h);
  return {
    z: v.z,
    tx: borner(fini(v.tx, 0), g.l * (1 - v.z) - mx, mx),
    ty: borner(fini(v.ty, 0), g.h * (1 - v.z) - my, my),
  };
}

/**
 * Vue ramenée dans les bornes : zoom entre ×1 et ×8, et le tracé couvre toujours la place de la carte au repos
 * (au jeu près). Sous `SEUIL_RETOUR`, c'est la vue d'ensemble, exactement.
 */
export function bornerVue(v: Vue, g: Geometrie): Vue {
  const z = bornerZoom(v.z);
  if (z < SEUIL_RETOUR) return VUE_ENSEMBLE;
  return bornerPosition({ z, tx: v.tx, ty: v.ty }, g);
}

/**
 * Pendant un geste (pincement, glissement) : la vue peut dépasser les bornes, de plus en plus difficilement.
 * Au lâcher, `bornerVue` donne la vue de repos et l'îlot y revient par une animation : aucune borne ne coupe net.
 */
export function assouplir(v: Vue, g: Geometrie): Vue {
  const zBrut = fini(v.z, 1);
  const z =
    zBrut < ZOOM_MIN
      ? Math.max(ZOOM_SOUPLE_MIN, ZOOM_MIN - (ZOOM_MIN - zBrut) * 0.5)
      : zBrut > ZOOM_MAX
        ? Math.min(ZOOM_SOUPLE_MAX, ZOOM_MAX + (zBrut - ZOOM_MAX) * 0.3)
        : zBrut;
  const dure = bornerPosition({ z: Math.max(z, ZOOM_MIN), tx: v.tx, ty: v.ty }, g);
  return {
    z,
    tx: dure.tx + (fini(v.tx, 0) - dure.tx) * 0.35,
    ty: dure.ty + (fini(v.ty, 0) - dure.ty) * 0.35,
  };
}

/**
 * Change le zoom en gardant fixe le point du calque placé sous `ancre` (pixels du calque au repos) :
 * la molette, le double-clic et le pincement zooment sous le curseur ou sous les doigts. Non borné.
 */
export function zoomerAutour(v: Vue, zCible: number, ancre: { x: number; y: number }): Vue {
  const z = fini(zCible, 1);
  const px = (ancre.x - v.tx) / v.z;
  const py = (ancre.y - v.ty) / v.z;
  return { z, tx: ancre.x - z * px, ty: ancre.y - z * py };
}

/** Centre de la carte au repos : l'ancre des boutons et du clavier. */
export const centreDe = (g: Geometrie): { x: number; y: number } => ({ x: g.l / 2, y: g.h / 2 });

export const deplacer = (v: Vue, dx: number, dy: number): Vue => ({
  z: v.z,
  tx: v.tx + dx,
  ty: v.ty + dy,
});

/** Palier supérieur (ou le maximum). */
export function palierSuivant(z: number): number {
  return PALIERS.find((p) => p > z * 1.02) ?? ZOOM_MAX;
}

/** Palier inférieur (ou la vue d'ensemble). */
export function palierPrecedent(z: number): number {
  return [...PALIERS].reverse().find((p) => p < z / 1.02) ?? ZOOM_MIN;
}

/** Palier « atteint » : le plus grand palier dont on est à moins de 15 % (noms de villes, trame de points). */
export function niveauDe(z: number): number {
  return [...PALIERS].reverse().find((p) => z >= p * 0.85) ?? ZOOM_MIN;
}

/** Indicateur de niveau : « ×1 », « ×2 », « ×2,6 ». */
export function libelleZoom(z: number): string {
  const arrondi = Math.round(bornerZoom(z) * 10) / 10;
  return `×${Number.isInteger(arrondi) ? arrondi : arrondi.toFixed(1).replace(".", ",")}`;
}

/** Amorti de sortie (cubique) : départ franc, arrivée douce. */
export const amorti = (k: number): number => 1 - (1 - borner(k, 0, 1)) ** 3;

/**
 * Vue intermédiaire d'une animation. Le zoom et la position avancent du même pas : le point d'ancrage commun aux
 * deux vues ne bouge pas à l'écran pendant tout le trajet. À la fin, la vue d'arrivée est rendue telle quelle.
 */
export function interpoler(a: Vue, b: Vue, k: number): Vue {
  if (k >= 1) return b;
  if (k <= 0) return a;
  return {
    z: a.z + (b.z - a.z) * k,
    tx: a.tx + (b.tx - a.tx) * k,
    ty: a.ty + (b.ty - a.ty) * k,
  };
}

/** Position à l'écran (pixels de la zone) d'un point du tracé, dans une vue. */
export function versEcran(x: number, y: number, v: Vue, g: Geometrie): { x: number; y: number } {
  const k = pxParUnite(g);
  return { x: g.x0 + v.tx + v.z * x * k, y: g.y0 + v.ty + v.z * y * k };
}

/** Le point est-il dans la zone (marge en pixels) ? */
export const dansLaZone = (p: { x: number; y: number }, g: Geometrie, marge = 0): boolean =>
  p.x >= -marge && p.x <= g.L + marge && p.y >= -marge && p.y <= g.H + marge;

/**
 * Vue qui cadre un groupe de points avec une marge (pixels) autour : un clic sur une pastille montre tous ses
 * membres. Points confondus : zoom maximum sur leur ville.
 */
export function cadrer(
  points: ReadonlyArray<{ x: number; y: number }>,
  g: Geometrie,
  margePx = 72,
): Vue {
  if (points.length === 0) return VUE_ENSEMBLE;
  const k = pxParUnite(g);
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const large = Math.max(1, g.l - 2 * margePx);
  const haut = Math.max(1, g.h - 2 * margePx);
  const zx = x1 > x0 ? large / ((x1 - x0) * k) : Infinity;
  const zy = y1 > y0 ? haut / ((y1 - y0) * k) : Infinity;
  const z = bornerZoom(Math.min(zx, zy, ZOOM_MAX));
  const cx = ((x0 + x1) / 2) * k;
  const cy = ((y0 + y1) / 2) * k;
  return bornerVue({ z, tx: g.l / 2 - z * cx, ty: g.h / 2 - z * cy }, g);
}

/** Inertie d'un glissement : vitesse (px/ms) amortie à chaque image ; `null` quand elle s'arrête. */
export function ralentir(
  vitesse: { x: number; y: number },
  dtMs: number,
): { x: number; y: number } | null {
  const f = 0.994 ** Math.max(0, dtMs);
  const v = { x: vitesse.x * f, y: vitesse.y * f };
  return Math.hypot(v.x, v.y) < 0.02 ? null : v;
}

// ───────────────────────────── Regroupement des personnes ─────────────────────────────

/** Rayon (pixels) de la couronne de `n` personnes : deux voisines ne se recouvrent pas. */
export function rayonCouronne(n: number): number {
  if (n < 2) return 0;
  return Math.max(22, Math.ceil(30 / (2 * Math.sin(Math.PI / n))));
}

/** Rayon (pixels) de la place prise à l'écran par un groupe de `n` personnes. */
export function emprise(n: number): number {
  if (n <= 1) return 15;
  if (n <= COURONNE_MAX_ZOOM) return rayonCouronne(n) + 15;
  return 24;
}

export interface Groupe {
  /** Clé stable : le premier identifiant du groupe. */
  cle: string;
  ids: ReadonlyArray<string>;
  /** Centre du groupe (unités du tracé). */
  x: number;
  y: number;
  lieu: string;
  ancre?: string;
  /** Nombre de villes distinctes : à une seule, le groupe ne se scindera jamais. */
  villes: number;
  /** `point` : une personne ; `couronne` : 2 à 6 personnes écartées autour du centre ; `pastille` : un nombre. */
  forme: "point" | "couronne" | "pastille";
  /** Rayon de la couronne en pixels (0 sinon). */
  rayon: number;
}

/** Place d'une personne dans son groupe : décalage en pixels autour du centre ; masquée dans une pastille. */
export interface Place {
  groupe: string;
  dx: number;
  dy: number;
  visible: boolean;
}

export interface Regroupement {
  groupes: Groupe[];
  places: Map<string, Place>;
}

/**
 * Regroupe les personnes par proximité À L'ÉCRAN, pour un zoom donné (`echelle` : pixels par unité du tracé,
 * zoom compris). Deux groupes fusionnent quand leurs emprises se touchent. Jusqu'à six personnes : une couronne
 * de points autour du centre ; au-delà : une pastille avec le nombre. Déterministe (ordre d'entrée).
 */
export function regrouper(
  points: ReadonlyArray<PointZoom>,
  echelle: number,
  /** Personnes sans point dans la page (ville de plus de six personnes) : leur groupe reste une pastille. */
  sansPoint: ReadonlySet<string> = new Set(),
): Regroupement {
  const e = echelle > 0 && Number.isFinite(echelle) ? echelle : 1;
  type Site = { pts: PointZoom[]; x: number; y: number };
  type Lot = { sites: Site[]; x: number; y: number; n: number };
  const sites = new Map<string, Site>();
  for (const p of points) {
    const cle = `${p.x.toFixed(1)}|${p.y.toFixed(1)}`;
    const s = sites.get(cle);
    if (s) s.pts.push(p);
    else sites.set(cle, { pts: [p], x: p.x, y: p.y });
  }
  const lots: Lot[] = [...sites.values()].map((s) => ({
    sites: [s],
    x: s.x,
    y: s.y,
    n: s.pts.length,
  }));
  // Fusion jusqu'à stabilité : une fusion agrandit l'emprise, qui peut toucher un voisin de plus.
  for (let change = true; change;) {
    change = false;
    boucle: for (let i = 0; i < lots.length; i++) {
      for (let j = i + 1; j < lots.length; j++) {
        const a = lots[i]!;
        const b = lots[j]!;
        if (Math.hypot(a.x - b.x, a.y - b.y) * e >= emprise(a.n) + emprise(b.n) + 4) continue;
        const n = a.n + b.n;
        lots[i] = {
          sites: [...a.sites, ...b.sites],
          x: (a.x * a.n + b.x * b.n) / n,
          y: (a.y * a.n + b.y * b.n) / n,
          n,
        };
        lots.splice(j, 1);
        change = true;
        break boucle;
      }
    }
  }
  const places = new Map<string, Place>();
  const groupes: Groupe[] = lots.map((lot) => {
    const membres = lot.sites.flatMap((s) => s.pts);
    const premier = membres[0]!;
    const principal = [...lot.sites].sort((a, b) => b.pts.length - a.pts.length)[0]!.pts[0]!;
    const forme: Groupe["forme"] = membres.some((m) => sansPoint.has(m.id))
      ? "pastille"
      : lot.n === 1
        ? "point"
        : lot.n <= COURONNE_MAX_ZOOM
          ? "couronne"
          : "pastille";
    const rayon = forme === "couronne" ? rayonCouronne(lot.n) : 0;
    membres.forEach((m, i) => {
      const angle = (2 * Math.PI * i) / lot.n - Math.PI / 2;
      places.set(m.id, {
        groupe: premier.id,
        dx: Math.round(Math.cos(angle) * rayon * 10) / 10 || 0,
        dy: Math.round(Math.sin(angle) * rayon * 10) / 10 || 0,
        visible: forme !== "pastille",
      });
    });
    const ancres = new Set(membres.map((m) => m.ancre ?? m.lieu));
    return {
      cle: premier.id,
      ids: membres.map((m) => m.id),
      x: lot.x,
      y: lot.y,
      lieu: principal.lieu,
      ...(ancres.size === 1 && premier.ancre ? { ancre: premier.ancre } : {}),
      villes: lot.sites.length,
      forme,
      rayon,
    };
  });
  return { groupes, places };
}

/**
 * Une pastille ne peut plus se scinder quand le zoom est au maximum ou que tous ses membres sont dans la même
 * ville : elle ouvre alors la liste de la ville, au lieu de zoomer.
 */
export function pastilleEstLien(g: Pick<Groupe, "villes" | "forme">, z: number): boolean {
  return g.forme === "pastille" && (z >= ZOOM_MAX - 0.01 || g.villes <= 1);
}

/** Une pastille d'au plus six personnes n'existe que parce qu'un membre n'a pas de point : elle ouvre la liste. */
export const pastilleSansPoint = (g: Pick<Groupe, "ids" | "forme">): boolean =>
  g.forme === "pastille" && g.ids.length <= COURONNE_MAX_ZOOM;

/** Annonce d'un groupe : « 3 collaborateurs autour de Lyon ». */
export const libellePastille = (n: number, lieu: string): string =>
  `${n} collaborateur${n > 1 ? "s" : ""}${lieu ? ` autour de ${lieu}` : ""}`;

// ───────────────────────────── Noms de villes ─────────────────────────────

export interface Obstacle {
  x: number;
  y: number;
  /** Rayon en pixels. */
  rayon: number;
}

export interface EtiquettePlacee extends EtiquetteVille {
  /** Côté du repère où le nom est écrit. */
  cote: "d" | "g" | "b" | "h";
  /** Écart entre le repère et le nom, en pixels. */
  ecart: number;
}

const HAUTEUR_NOM_PX = 22;
const ORDRE_GENRE: ReadonlyArray<EtiquetteVille["genre"]> = ["siege", "grande", "ville"];

/**
 * Noms candidats à un palier, du plus important au moins important. Sous ×2 : le siège et les villes qui portent
 * un repère. Dès ×2 : les grandes villes aussi, même sans repère (elles situent la carte). Le siège d'abord, puis
 * les grandes villes, puis les autres ; le placement (`placerEtiquettes`) masque celles qui ne tiennent pas, donc
 * les moins importantes : à ×4 et ×8 la place suffit pour toutes les villes d'un repère.
 */
export function etiquettesDuNiveau(
  toutes: ReadonlyArray<EtiquetteVille>,
  niveau: number,
): EtiquetteVille[] {
  return toutes
    .filter((e) => e.genre === "siege" || e.avecPoint === true || niveau >= 2)
    .sort(
      (a, b) =>
        ORDRE_GENRE.indexOf(a.genre) - ORDRE_GENRE.indexOf(b.genre) ||
        Number(b.avecPoint === true) - Number(a.avecPoint === true) ||
        (b.poids ?? 0) - (a.poids ?? 0) ||
        a.nom.localeCompare(b.nom, "fr"),
    );
}

export interface Boite {
  x: number;
  y: number;
  l: number;
  h: number;
}

const seTouchent = (a: Boite, b: Boite, marge = 3): boolean =>
  a.x < b.x + b.l + marge &&
  b.x < a.x + a.l + marge &&
  a.y < b.y + b.h + marge &&
  b.y < a.y + a.h + marge;

function toucheDisque(b: Boite, cx: number, cy: number, r: number): boolean {
  const px = borner(cx, b.x, b.x + b.l);
  const py = borner(cy, b.y, b.y + b.h);
  return Math.hypot(cx - px, cy - py) < r;
}

/**
 * Place les noms sans chevauchement, à un zoom donné (`echelle` : pixels par unité, zoom compris). Les candidats
 * arrivent du plus important au moins important : un nom qui ne tient ni à droite, ni à gauche, ni dessous, ni
 * dessus de son repère est masqué. `obstacles` : les repères et groupes déjà à l'écran. `dedans` : le nom doit
 * tenir dans cette boîte ; `interdits` : il ne doit pas toucher celles-ci (les commandes du zoom). Boîtes en
 * pixels, dans le même repère que les positions × `echelle`.
 */
export function placerEtiquettes(
  candidats: ReadonlyArray<EtiquetteVille>,
  obstacles: ReadonlyArray<Obstacle>,
  echelle: number,
  largeurDe: (nom: string) => number,
  dedans?: Boite,
  interdits: ReadonlyArray<Boite> = [],
): EtiquettePlacee[] {
  const posees: Boite[] = [];
  const rendues: EtiquettePlacee[] = [];
  for (const c of candidats) {
    const ax = c.x * echelle;
    const ay = c.y * echelle;
    const propre = obstacles.find((o) => Math.hypot(o.x - c.x, o.y - c.y) * echelle < 2);
    const ecart = (propre?.rayon ?? 5) + 5;
    const l = largeurDe(c.nom);
    const h = HAUTEUR_NOM_PX;
    const essais: [EtiquettePlacee["cote"], Boite][] = [
      ["d", { x: ax + ecart, y: ay - h / 2, l, h }],
      ["g", { x: ax - ecart - l, y: ay - h / 2, l, h }],
      ["b", { x: ax - l / 2, y: ay + ecart, l, h }],
      ["h", { x: ax - l / 2, y: ay - ecart - h, l, h }],
    ];
    const libre = essais.find(
      ([, b]) =>
        (!dedans ||
          (b.x >= dedans.x &&
            b.y >= dedans.y &&
            b.x + b.l <= dedans.x + dedans.l &&
            b.y + b.h <= dedans.y + dedans.h)) &&
        !posees.some((p) => seTouchent(p, b)) &&
        !interdits.some((i) => seTouchent(i, b, 6)) &&
        !obstacles.some(
          (o) => o !== propre && toucheDisque(b, o.x * echelle, o.y * echelle, o.rayon + 2),
        ),
    );
    if (!libre) continue;
    posees.push(libre[1]);
    rendues.push({ ...c, cote: libre[0], ecart });
  }
  return rendues;
}

/** Largeur estimée d'un nom (pixels) quand le navigateur ne sait pas mesurer (tests, premier rendu). */
export const largeurEstimee = (nom: string): number => Math.ceil(nom.length * 7.4 + 18);

/**
 * Trame de points de la silhouette : la taille des points à l'écran ne change jamais (rayon divisé par le zoom) ;
 * le pas de la trame est divisé par deux à chaque palier (les points déjà dessinés restent à leur place).
 */
export const PAS_TRAME = 14;
export const RAYON_TRAME = 2.2;
export function trameDe(z: number): { pas: number; rayon: number } {
  const zoom = Math.max(ZOOM_SOUPLE_MIN, fini(z, 1));
  const division = 2 ** Math.max(0, Math.round(Math.log2(zoom)));
  return { pas: PAS_TRAME / division, rayon: RAYON_TRAME / zoom };
}

/** Dimensions du repère du tracé (réexportées pour l'îlot). */
export const REPERE = { l: LARGEUR_CARTE, h: HAUTEUR_CARTE } as const;
