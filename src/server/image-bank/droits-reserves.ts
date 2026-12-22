/**
 * Licence « tous droits réservés » par image, et reconnaissance des photos du fondateur.
 *
 * Fonctions PURES, sans lecture ni horloge. Jusqu'ici seul un LOGO pouvait être « tous droits
 * réservés » (reconnu par son slug, `imageEstUnLogo`) ; toute autre image sortait en CC BY 4.0,
 * quelle que soit la colonne `licenseType`. Les photos du fondateur
 * sont © AXION IA SAS, tous droits réservés : jamais CC BY.
 */

/** Valeur de `ImageAsset.licenseType` pour une image sous tous droits réservés. */
export const LICENCE_TOUS_DROITS_RESERVES = "all-rights-reserved";

/**
 * Préfixe du slug canonique d'une photo du fondateur importée sans « axion-ia- » devant.
 * Les 7 images historiques (`axion-ia-williams-jullin-…`, CC BY) ne le portent pas : elles
 * gardent leur régime et leur signature « Par Axion IA SAS ».
 */
export const PREFIXE_SLUG_PHOTO_FONDATEUR = "williams-jullin-";

export type LangueMention = "fr" | "en";

export function estSousDroitsReserves(image: { licenseType?: string | null }): boolean {
  return image.licenseType === LICENCE_TOUS_DROITS_RESERVES;
}

/**
 * Vrai si l'image est une photo du fondateur : licence tous droits réservés ET slug canonique
 * préfixé. `slugCanonique` prime (le slug d'une traduction peut différer par langue).
 */
export function estPhotoFondateur(image: {
  slug?: string | null;
  slugCanonique?: string | null;
  licenseType?: string | null;
}): boolean {
  if (!estSousDroitsReserves(image)) return false;
  const slug = image.slugCanonique ?? image.slug;
  return typeof slug === "string" && slug.startsWith(PREFIXE_SLUG_PHOTO_FONDATEUR);
}

/**
 * Vrai si le fondateur PARAÎT sur l'image, quelle que soit sa licence : ses photos (`williams-jullin-…`) et les
 * 7 mises en situation (`axion-ia-williams-jullin-…`). Ne règle que le ton de la page, jamais la signature ni les
 * droits (voir `estPhotoFondateur`).
 */
export function montreLeFondateur(image: { slug?: string | null }): boolean {
  return /^(?:axion-ia-)?williams-jullin-/.test(image.slug ?? "");
}

/**
 * Genre d'une image où il paraît : vraie photo (`williams-jullin-…`) ou mise en situation (`axion-ia-williams-jullin-…`).
 * `null` pour toute autre image. Sert aux « Images voisines » : ces pages ne montrent que des images du même genre.
 */
export function genrePhotoFondateur(slug: string | null | undefined): "photo" | "situation" | null {
  if (!slug || !montreLeFondateur({ slug })) return null;
  return slug.startsWith(PREFIXE_SLUG_PHOTO_FONDATEUR) ? "photo" : "situation";
}

export function mentionDroitsReserves(titulaire: string, annee: number, langue: LangueMention) {
  return langue === "fr"
    ? `© ${annee} ${titulaire} — Tous droits réservés.`
    : `© ${annee} ${titulaire} — All rights reserved.`;
}

/**
 * Champs de licence à écrire à l'import, d'après le choix de la console. Sans choix : CC BY 4.0
 * (comportement inchangé). Pour « tous droits réservés » : aucune URL de licence.
 */
export function champsLicenceImport(args: {
  licenseType?: string | undefined;
  copyrightHolder?: string | undefined;
  photographerName?: string | undefined;
}): {
  licenseType?: string;
  licenseUrl?: string;
  copyrightHolder?: string;
  photographerName?: string;
} {
  return {
    ...(args.licenseType === LICENCE_TOUS_DROITS_RESERVES
      ? { licenseType: LICENCE_TOUS_DROITS_RESERVES }
      : {}),
    ...(args.copyrightHolder ? { copyrightHolder: args.copyrightHolder } : {}),
    ...(args.photographerName ? { photographerName: args.photographerName } : {}),
  };
}

/**
 * Règle « jamais deux fois la même photo du fondateur sur une page ».
 * Rend les clés présentes plus d'une fois (sans doublon dans le résultat).
 */
export function photosEnDouble(cles: readonly string[]): string[] {
  const vues = new Set<string>();
  const doubles = new Set<string>();
  for (const c of cles) (vues.has(c) ? doubles : vues).add(c);
  return [...doubles];
}
