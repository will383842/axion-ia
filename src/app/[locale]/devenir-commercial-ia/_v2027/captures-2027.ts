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
  pageTel: {
    src: "/refonte/pages/landing-apporteurs/page-tel.webp",
    largeur: 780,
    hauteur: 1688,
    alt: "Exemple sur téléphone : la page web d’une apporteuse fictive, Julie, à Lyon, avec son initiale à la place d’une photo.",
  },
  pageBureau: {
    src: "/refonte/pages/landing-apporteurs/page-bureau.webp",
    largeur: 2880,
    hauteur: 1800,
    alt: "Exemple sur ordinateur : la page web d’une apporteuse fictive, Julie, à Lyon, avec sa présentation et la carte de son département.",
  },
  primesTel: {
    src: "/refonte/pages/landing-apporteurs/primes-tel.webp",
    largeur: 780,
    hauteur: 1688,
    alt: "Exemple sur téléphone : un challenge à venir dans l’espace apporteur, avec sa prime, la condition à remplir et le début du calendrier.",
  },
  primesBureau: {
    src: "/refonte/pages/landing-apporteurs/primes-bureau.webp",
    largeur: 2880,
    hauteur: 1800,
    alt: "Exemple sur ordinateur : un challenge à venir dans l’espace apporteur, avec le menu, la prime, la condition à remplir et le calendrier.",
  },
  espaceTel: {
    src: "/refonte/pages/landing-apporteurs/espace-tel.webp",
    largeur: 780,
    hauteur: 1688,
    alt: "Exemple sur téléphone : l’accueil de l’espace apporteur, avec les boutons principaux, le prochain virement et le début de la liste des entreprises.",
  },
  espaceBureau: {
    src: "/refonte/pages/landing-apporteurs/espace-bureau.webp",
    largeur: 2880,
    hauteur: 1800,
    alt: "Exemple sur ordinateur : l’accueil de l’espace apporteur, avec le menu, le prochain virement, trois entreprises fictives et un challenge à venir.",
  },
};
