/** Le QR d'un flyer à remplir : une seule géométrie, pour le PDF et pour l'aperçu. */
import { cheminsQr, type RectQr } from "../flyers-2027/rendu/qr";

/** Les modules sombres sur tout le côté `cote`, en mm depuis le coin haut gauche de la zone du QR. */
export function modulesQr(url: string, cote: number): RectQr[] {
  // Le traceur des flyers 2027 garde une marge d'un module dans son carré : on la retire et on étire les
  // modules sur tout le côté. Le premier module (coin du QR) donne la largeur de cette marge.
  const rects = cheminsQr(url, 1);
  const marge = Math.min(...rects.map((r) => r.x));
  const echelle = cote / (1 - 2 * marge);
  return rects.map((r) => {
    const y = (r.y - marge) * echelle;
    // Le recouvrement des lignes ne déborde pas sous la dernière.
    return {
      x: (r.x - marge) * echelle,
      y,
      l: r.l * echelle,
      h: Math.min(r.h * echelle, cote - y),
    };
  });
}
