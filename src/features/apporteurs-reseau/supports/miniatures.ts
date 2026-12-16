/**
 * Les MINIATURES des fiches de « Mes supports » : la première page de chaque fiche, en WebP statique (générées par
 * `scripts/apporteurs/miniatures-fiches.tsx`, identité fictive). PUR : aucune base, aucun rendu.
 *
 * Toutes les fiches sont en A4 ou A5 (rapport 1 : √2) : une seule taille d'affichage, posée en `width`/`height`
 * sur l'image, donc CLS nul. Le fichier est rendu à 2× pour un écran dense.
 */

/** Largeur d'affichage de la miniature, en pixels CSS. */
export const LARGEUR_MINIATURE = 300;
/** Hauteur d'affichage (A4 et A5 : 1 : √2). */
export const HAUTEUR_MINIATURE = Math.round(LARGEUR_MINIATURE * Math.SQRT2);

/** Le chemin public de la miniature d'une fiche (servi par le CDN, sans donnée personnelle). */
export function cheminMiniature(cle: string): string {
  return `/images/apporteurs/supports/miniatures/${cle}.webp`;
}

/** Largeur maximale de l'aperçu d'un visuel du kit réseaux, en pixels (2× la plus grande largeur affichée). */
export const LARGEUR_APERCU_KIT = 960;

/**
 * Largeur à laquelle un aperçu est RASTÉRISÉ (pixels). Plus petite que `LARGEUR_APERCU_KIT` : la plus grande largeur
 * affichée est 460 px (bannières) ou 180 px (verticaux), donc 640 px reste net (1,4× à 3,5×) ; le coût de la
 * rastérisation suit le nombre de pixels (mesuré le 2026-12-12 : ~8 s pour un 1080 × 1920 pleine taille).
 * Le téléchargement n'est PAS concerné : il garde la taille exacte du réseau.
 */
export const LARGEUR_RENDU_APERCU_KIT = 640;

/** Les dimensions de l'aperçu d'une image `largeur × hauteur` : même rapport, jamais agrandie. */
export function dimensionsApercu(
  largeur: number,
  hauteur: number,
): { largeur: number; hauteur: number } {
  const l = Math.min(largeur, LARGEUR_APERCU_KIT);
  return { largeur: l, hauteur: Math.round((hauteur * l) / largeur) };
}
