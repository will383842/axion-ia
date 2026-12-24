/**
 * Licence « tous droits réservés » par image, et reconnaissance des photos du fondateur.
 *
 * Fonctions PURES, sans lecture ni horloge. Jusqu'ici seul un LOGO pouvait être « tous droits
 * réservés » (reconnu par son slug, `imageEstUnLogo`) ; toute autre image sortait en CC BY 4.0,
 * quelle que soit la colonne `licenseType`. Les photos du fondateur (liste explicite,
 * `src/content/galerie/photos-fondateur.ts`) sont © AXION IA SAS, tous droits réservés : jamais CC BY.
 */

import { imageEstUnLogo } from "@/content/galerie/classement";
import { imageEstFaiteParIa } from "@/content/galerie/images-ia";
import { estPhotoDuFondateur } from "@/content/galerie/photos-fondateur";

/** Valeur de `ImageAsset.licenseType` pour une image sous tous droits réservés. */
export const LICENCE_TOUS_DROITS_RESERVES = "all-rights-reserved";

/**
 * Tous droits réservés, usage de presse et de citation autorisé : les LOGOS seulement. Valeur
 * de texte de la colonne `licenseType` : aucune migration. Posée par `scripts/seed-images.cjs`
 * (champ `licence` des fiches, documenté dans `docs/image-bank/LICENCES.md`).
 */
export const LICENCE_DROITS_RESERVES_PRESSE = "all-rights-reserved-press";

/**
 * Préfixe du slug canonique d'une photo du fondateur importée sans « axion-ia- » devant.
 * Il ne sert qu'à la SIGNATURE (« Par Williams Jullin »), jamais à la licence. Les 7 images
 * historiques (`axion-ia-williams-jullin-…`) ne le portent pas : signées « Par Axion IA SAS ».
 */
export const PREFIXE_SLUG_PHOTO_FONDATEUR = "williams-jullin-";

export type LangueMention = "fr" | "en";

/**
 * Troisième état : AUCUNE licence annoncée (images faites par IA, liste fermée `images-ia`). Les droits
 * ne sont pas prouvés : ni CC BY, ni « tous droits réservés », ni « © ». Le crédit reste donné.
 * Valeur d'affichage seulement : la colonne `licenseType` n'est pas réécrite.
 */
export const LICENCE_NON_ANNONCEE = "no-license-announced";

export function estSansLicenceAnnoncee(image: { licenseType?: string | null }): boolean {
  return image.licenseType === LICENCE_NON_ANNONCEE;
}

export function estSousDroitsReserves(image: { licenseType?: string | null }): boolean {
  return (
    image.licenseType === LICENCE_TOUS_DROITS_RESERVES ||
    image.licenseType === LICENCE_DROITS_RESERVES_PRESSE
  );
}

/**
 * Licence qui fait foi à l'affichage, même si la ligne en base dit encore `cc-by-4.0` : règle
 * d'affichage, sans écriture en base. Une photo du fondateur est « tous droits réservés », sans
 * autorisation de presse ni de citation (mentions légales, « Licence des images ») ; un logo d'Axion IA
 * est « tous droits réservés, usage de presse et de citation autorisé ». Une image faite par IA n'annonce
 * aucune licence. Toute autre image garde la valeur de sa colonne. `slugCanonique` : slug de l'image, quand `slug` est celui d'une traduction.
 */
export function licenceAffichee(image: {
  slug?: string | null;
  slugCanonique?: string | null;
  module?: string | null;
  licenseType?: string | null;
}): string | null {
  if (estPhotoDuFondateur(image)) return LICENCE_TOUS_DROITS_RESERVES;
  if (imageEstUnLogo(image)) return LICENCE_DROITS_RESERVES_PRESSE;
  if (imageEstFaiteParIa(image.slug) || imageEstFaiteParIa(image.slugCanonique)) {
    return LICENCE_NON_ANNONCEE;
  }
  return image.licenseType ?? null;
}

/** Le badge « CC BY » n'est permis que là : jamais sur un logo, une image réservée ou faite par IA. */
export function estSousLicenceLibre(image: Parameters<typeof licenceAffichee>[0]): boolean {
  const licence = { licenseType: licenceAffichee(image) };
  return !estSousDroitsReserves(licence) && !estSansLicenceAnnoncee(licence);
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

/** Libellé du régime réservé, sans point final. Une seule source pour la page, le JSON-LD et le XMP. */
export function libelleDroitsReserves(
  licenseType: string | null | undefined,
  langue: LangueMention,
): string {
  if (licenseType === LICENCE_DROITS_RESERVES_PRESSE) {
    return langue === "fr"
      ? "Tous droits réservés, usage de presse et de citation autorisé"
      : "All rights reserved, press and quotation use permitted";
  }
  return langue === "fr" ? "Tous droits réservés" : "All rights reserved";
}

export function mentionDroitsReserves(
  titulaire: string,
  annee: number,
  langue: LangueMention,
  licenseType?: string | null,
) {
  return `© ${annee} ${titulaire} — ${libelleDroitsReserves(licenseType, langue)}.`;
}

/** Ce qu'on peut faire d'une image réservée (hors logo), avant la mention à recopier. */
export function consigneDroitsReserves(
  licenseType: string | null | undefined,
  langue: LangueMention,
): string {
  if (licenseType === LICENCE_DROITS_RESERVES_PRESSE) {
    return langue === "fr"
      ? "Usage de presse et de citation autorisé. Tout autre usage demande une autorisation écrite. Mention de droits :"
      : "Press and quotation use permitted. Any other use requires written permission. Rights notice:";
  }
  return langue === "fr"
    ? "Cette image n'est pas réutilisable sans autorisation écrite. Mention de droits :"
    : "This image may not be reused without written permission. Rights notice:";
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
