/** Les modules sombres d'un QR, en rectangles (une course par ligne), dans un carré de `cote` mm. */
export interface RectQr {
  readonly x: number;
  readonly y: number;
  readonly l: number;
  readonly h: number;
}

interface FabriqueQr {
  create(
    texte: string,
    options: { errorCorrectionLevel: "M" },
  ): { modules: { size: number; data: ArrayLike<number> } };
}

/** Zone calme laissée dans le carré, en modules, de chaque côté (le bloc blanc du flyer en ajoute). */
const CALME = 1;

export function cheminsQr(fabrique: FabriqueQr, url: string, cote: number): RectQr[] {
  const { size, data } = fabrique.create(url, { errorCorrectionLevel: "M" }).modules;
  const u = cote / (size + 2 * CALME);
  const rects: RectQr[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!data[y * size + x]) continue;
      let fin = x;
      while (fin + 1 < size && data[y * size + fin + 1]) fin++;
      // Un cheveu de recouvrement : sans lui, des liserés blancs apparaissent entre les lignes à l'écran.
      rects.push({ x: (x + CALME) * u, y: (y + CALME) * u, l: (fin - x + 1) * u, h: u * 1.02 });
      x = fin;
    }
  }
  return rects;
}
