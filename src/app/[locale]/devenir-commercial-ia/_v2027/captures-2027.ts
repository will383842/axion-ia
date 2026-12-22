/**
 * Les vraies captures de la landing (liste : `refonte-2027/41-landing-apporteurs/CAPTURES-A-FAIRE.md`, dépôt des plans).
 * Règle : on n'affiche JAMAIS une image provisoire ni inventée. Tant qu'une capture n'est pas prise sur la page codée
 * (compte d'exemple, préproduction), son entrée reste `null` et la section s'affiche sans image.
 * Une capture posée : fichier WebP dans `public/refonte/pages/landing-apporteurs/`, dimensions réelles du fichier.
 */
export interface CaptureEcran {
  src: string;
  largeur: number;
  hauteur: number;
  alt: string;
}

export const CAPTURES: {
  pageTel: CaptureEcran | null;
  pageBureau: CaptureEcran | null;
  primesTel: CaptureEcran | null;
  primesBureau: CaptureEcran | null;
  espaceTel: CaptureEcran | null;
  espaceBureau: CaptureEcran | null;
} = {
  pageTel: null,
  pageBureau: null,
  primesTel: null,
  primesBureau: null,
  espaceTel: null,
  espaceBureau: null,
};
