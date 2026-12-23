/**
 * Licence « tous droits réservés » par image, et reconnaissance des photos du fondateur.
 *
 * Fonctions PURES, sans lecture ni horloge. Jusqu'ici seul un LOGO pouvait être « tous droits
 * réservés » (reconnu par son slug, `imageEstUnLogo`) ; toute autre image sortait en CC BY 4.0,
 * quelle que soit la colonne `licenseType`. Les photos du fondateur (liste explicite,
 * `src/content/galerie/photos-fondateur.ts`) sont © AXION IA SAS, tous droits réservés : jamais CC BY.
 */

import { estPhotoDuFondateur } from "@/content/galerie/photos-fondateur";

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
 * Licence qui fait foi à l'affichage, même si la ligne en base dit encore `cc-by-4.0` : règle
 * d'affichage, sans écriture en base. Une photo du fondateur est « tous droits réservés » ; toute
 * autre image garde la valeur de sa colonne. `slugCanonique` : slug de l'image, quand `slug` est
 * celui d'une traduction.
 */
export function licenceAffichee(image: {
  slug?: string | null;
  slugCanonique?: string | null;
  module?: string | null;
  licenseType?: string | null;
}): string | null {
  if (estPhotoDuFondateur(image)) return LICENCE_TOUS_DROITS_RESERVES;
  return image.licenseType ?? null;
}

/** Vrai si la licence affichée n'est pas réservée (les logos sont traités à part par l'appelant). */
export function estSousLicenceLibre(image: Parameters<typeof licenceAffichee>[0]): boolean {
  return !estSousDroitsReserves({ licenseType: licenceAffichee(image) });
}

/**
 * Vrai si l'image est SIGNÉE par le fondateur : licence tous droits réservés ET slug canonique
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
