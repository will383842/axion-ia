/**
 * Nom parlant STOCKÉ d'une image d'épingle : le slug de l'asset (`<nom>-<8 premiers caractères de
 * l'id>`) sans son suffixe. Les URL rendues et purgées en sont toujours dérivées, jamais du
 * `nomFichier` du dernier envoi (qui peut différer du nom stocké).
 */
export const nomParlantDe = (slug: string): string => slug.replace(/-[0-9a-f]{8}$/, "");
