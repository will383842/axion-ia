// Fonctions PURES des graphiques V10 (DS-9) : bornes, positions, courbe lissée monotone.
// Aucune dépendance : le même calcul sert l'aire, les barres et la sparkline.

/** Le zéro d'une aire est tracé 8 px AU-DESSUS de la ligne de base : trait et points ne la croisent jamais. */
export const DECALAGE_ZERO = 8;

/** Un mois d'un graphique : `texte` est la valeur DÉJÀ formatée par l'appelant (€, « 3 déclarées »…). */
export type PointMois = {
  cle: string;
  libelle: string;
  lettre: string;
  valeur: number;
  texte: string;
};
export type Point = readonly [number, number];
export type Cadre = { ymax: number; haut: number; bas: number; decalage: number };

const PAS = [
  2, 4, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200, 250, 300, 400, 500, 600, 800,
  1000, 1200, 1500, 2000, 2500, 3000,
];

/** Le plus petit palier rond qui laisse au moins 12 % d'air au-dessus du maximum. */
export const maximumLisible = (max: number): number =>
  PAS.find((p) => p >= Math.max(max, 1) * 1.12) ?? Math.ceil(max * 1.2);

/** Teinte d'un graphique : `--color-chart-1` à `--color-chart-6`, jamais autre chose. */
export const couleurGraphique = (n: number): string =>
  `var(--color-chart-${Math.min(6, Math.max(1, Math.round(n)))})`;

/** Ordonnée SVG d'une valeur : jamais sous zéro (base − décalage), jamais au-dessus du maximum (haut). */
export function ordonnee(v: number, { ymax, haut, bas, decalage }: Cadre): number {
  const r = ymax > 0 ? Math.min(Math.max(v, 0), ymax) / ymax : 0;
  return bas - decalage - r * (bas - haut - decalage);
}

/** Abscisses régulières de `n` points, d'une marge à l'autre ; un seul point : au milieu. */
export function abscisses(n: number, largeur: number, marge: number): number[] {
  if (n <= 1) return n === 1 ? [largeur / 2] : [];
  return Array.from({ length: n }, (_, i) => marge + ((largeur - 2 * marge) * i) / (n - 1));
}

const f = (x: number) => x.toFixed(1);

/** Chemin SVG lissé, MONOTONE (Fritsch-Carlson) : aucun dépassement entre deux points. */
export function cheminLisse(pts: readonly Point[]): string {
  const n = pts.length;
  if (n === 0) return "";
  if (n < 3) return pts.map((p, i) => `${i ? "L" : "M"}${f(p[0])} ${f(p[1])}`).join(" ");
  const dx: number[] = [];
  const sl: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1]![0] - pts[i]![0]);
    sl.push((pts[i + 1]![1] - pts[i]![1]) / dx[i]!);
  }
  const m: number[] = [sl[0]!];
  for (let i = 1; i < n - 1; i++) m.push(sl[i - 1]! * sl[i]! <= 0 ? 0 : (sl[i - 1]! + sl[i]!) / 2);
  m.push(sl[n - 2]!);
  for (let i = 0; i < n - 1; i++) {
    if (sl[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i]! / sl[i]!;
    const b = m[i + 1]! / sl[i]!;
    const h = Math.hypot(a, b);
    if (h > 3) {
      m[i] = (3 * a * sl[i]!) / h;
      m[i + 1] = (3 * b * sl[i]!) / h;
    }
  }
  let d = `M${f(pts[0]![0])} ${f(pts[0]![1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[i + 1]!;
    const lo = Math.min(y0, y1);
    const hi = Math.max(y0, y1);
    const c1 = Math.min(hi, Math.max(lo, y0 + (m[i]! * dx[i]!) / 3));
    const c2 = Math.min(hi, Math.max(lo, y1 - (m[i + 1]! * dx[i]!) / 3));
    d += ` C${f(x0 + dx[i]! / 3)} ${f(c1)} ${f(x1 - dx[i]! / 3)} ${f(c2)} ${f(x1)} ${f(y1)}`;
  }
  return d;
}

/** Barre aux coins du haut arrondis (x, y = haut de la barre, base en y + h). */
export function barreArrondie(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, w / 2, h);
  return `M${f(x)} ${f(y + h)}V${f(y + rr)}Q${f(x)} ${f(y)} ${f(x + rr)} ${f(y)}H${f(x + w - rr)}Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + rr)}V${f(y + h)}Z`;
}

/**
 * Côté d'ancrage d'une info-bulle selon la position horizontale du point (0 à 1) : à gauche du
 * graphique l'info-bulle part du bord gauche, à droite elle finit au bord droit, au milieu elle est
 * centrée. Avec une largeur maximale de 12 rem, aucune ne déborde à 360 px.
 */
export function ancrageInfobulle(fraction: number): "debut" | "milieu" | "fin" {
  if (fraction < 0.3) return "debut";
  if (fraction > 0.7) return "fin";
  return "milieu";
}
