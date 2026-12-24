/**
 * Géométrie du cadre UNIQUE des pages d'image (`public/refonte/pages/galerie-fiche.css`).
 * Le cadre a la même taille pour toutes les images ; l'image y est posée entière. Une image étroite (portrait) y est
 * donc affichée moins large qu'une bannière : `sizes` le dit au navigateur, qui prend alors un fichier plus léger.
 * Fonctions pures. Si une proportion change ici, elle change aussi dans la feuille (un test compare les deux).
 */

/** Largeur / hauteur du cadre : téléphone, puis à partir de 640 px. Vignettes voisines : carré partout. */
export const CADRE_TELEPHONE = { l: 1, h: 1 } as const;
export const CADRE_LARGE = { l: 5, h: 4 } as const;

/** Part de la largeur du cadre qu'occupe l'image : 1 pour une image au moins aussi large que le cadre. */
function part(largeur: number, hauteur: number, cadre: { l: number; h: number }): number {
  if (!(largeur > 0) || !(hauteur > 0)) return 1;
  return Math.min(1, largeur / hauteur / (cadre.l / cadre.h));
}

/**
 * `sizes` de l'image principale (candidate LCP). Sur un téléphone à écran très dense (3 points par pixel), on demande
 * un fichier à 2 points : la différence ne se voit pas à cette taille, le fichier pèse environ moitié moins, et un appui
 * sur l'image ouvre l'original.
 */
export function taillesImageFiche(largeur: number, hauteur: number): string {
  const tel = part(largeur, hauteur, CADRE_TELEPHONE);
  const large = part(largeur, hauteur, CADRE_LARGE);
  return [
    `(min-width: 1600px) ${Math.ceil(710 * large)}px`,
    `(min-width: 1024px) ${Math.ceil(45 * large)}vw`,
    `(min-width: 768px) ${Math.ceil(656 * large)}px`,
    `(min-width: 640px) ${Math.ceil(91 * large)}vw`,
    `(min-resolution: 2.5dppx) ${Math.ceil(58 * tel)}vw`,
    `${Math.ceil(87 * tel)}vw`,
  ].join(", ");
}

/** `sizes` d'une vignette voisine : 2 colonnes, puis 4 à partir de 900 px. */
export function taillesVignetteFiche(largeur: number, hauteur: number): string {
  const f = part(largeur, hauteur, { l: 1, h: 1 });
  return [
    `(min-width: 1600px) ${Math.ceil(330 * f)}px`,
    `(min-width: 900px) ${Math.ceil(22 * f)}vw`,
    `${Math.ceil(43 * f)}vw`,
  ].join(", ");
}
