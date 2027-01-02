/**
 * Grands aperçus (texte, image, vidéo) autorisés à TOUS les moteurs : Bing et les autres ne lisent pas
 * la balise `googlebot`, seulement `robots`. Réservé aux pages indexables : une page `noindex` ne les
 * porte pas. Next remplace `robots` en entier d'un niveau à l'autre : toute page qui le fixe les reprend.
 */
export const APERCUS_LARGES = {
  "max-snippet": -1,
  "max-image-preview": "large",
  "max-video-preview": -1,
} as const;

/** `robots` d'une page indexable qui fixe la balise elle-même. */
export const ROBOTS_INDEXABLE = { index: true, follow: true, ...APERCUS_LARGES } as const;
