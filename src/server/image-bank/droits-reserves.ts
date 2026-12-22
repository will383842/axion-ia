/**
 * Licence « tous droits réservés » par image, et reconnaissance des photos du fondateur.
 *
 * Fonctions PURES, sans lecture ni horloge. Jusqu'ici seul un LOGO pouvait être « tous droits
 * réservés » (reconnu par son slug, `imageEstUnLogo`) ; toute autre image sortait en CC BY 4.0,
 * quelle que soit la colonne `licenseType`. Les photos du fondateur
 * sont © AXION IA SAS, tous droits réservés : jamais CC BY.
 */

import { MENTION_LOGO_DROITS_RESERVES } from "@/content/galerie/classement";

/** Valeur de `ImageAsset.licenseType` pour une image sous tous droits réservés. */
export const LICENCE_TOUS_DROITS_RESERVES = "all-rights-reserved";

/**
 * Tous droits réservés, usage de presse et de citation autorisé (logos officiels). Simple valeur
 * de texte de la colonne `licenseType` : aucune migration. Posée par `scripts/seed-images.cjs`
 * (champ `licence` des fiches, documenté dans `docs/image-bank/LICENCES.md`).
 */
export const LICENCE_DROITS_RESERVES_PRESSE = "all-rights-reserved-press";

/**
 * Préfixe du slug canonique d'une photo du fondateur importée sans « axion-ia- » devant.
 * Les 7 images historiques (`axion-ia-williams-jullin-…`, CC BY) ne le portent pas : elles
 * gardent leur régime et leur signature « Par Axion IA SAS ».
 */
export const PREFIXE_SLUG_PHOTO_FONDATEUR = "williams-jullin-";

export type LangueMention = "fr" | "en";

export function estSousDroitsReserves(image: { licenseType?: string | null }): boolean {
  return (
    image.licenseType === LICENCE_TOUS_DROITS_RESERVES ||
    image.licenseType === LICENCE_DROITS_RESERVES_PRESSE
  );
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

/** Phrase de droits d'un logo : celle du site, complétée si l'usage de presse est autorisé. */
export function mentionLogo(licenseType: string | null | undefined): string {
  return licenseType === LICENCE_DROITS_RESERVES_PRESSE
    ? "Logo Axion-IA.com : tous droits réservés, usage de presse et de citation autorisé."
    : MENTION_LOGO_DROITS_RESERVES;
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
