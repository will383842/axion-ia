/**
 * Crédit et licence écrits DANS le fichier image de la banque `/galerie` (lot L7 du plan hub-2027).
 *
 * Fonction PURE : aucune lecture, aucune horloge, aucune année en dur, aucun `DigitalSourceType`,
 * aucune donnée de GPS ni d'appareil. Réutilise l'échappement XML et la forme `rdf:Alt` du paquet
 * des épingles (`src/server/epingles/xmp.ts`), sans en changer le comportement.
 *
 * Champs écrits (les mêmes que ceux que Google lit pour « Licence » et « Créditer » sur une image) :
 *  - `xmpRights:WebStatement` : URL de la licence (CC BY 4.0 par défaut) ;
 *  - `plus:Licensor/LicensorURL` : la fiche de l'image sur le site ;
 *  - `photoshop:Credit` : le `creditText` du JSON-LD ;
 *  - `dc:rights` : le `copyrightNotice` du JSON-LD ;
 *  - `dc:creator` : le créateur (même valeur que le crédit).
 *
 * Écriture dans le fichier : `xmp-webp.ts` (sans ré-encoder, donc sans toucher aux pixels).
 */
import { alt, echapper } from "@/server/epingles/xmp";

export interface CreditBanque {
  /** Même valeur que `creditText` du JSON-LD (ex. « Axion IA SAS »). */
  readonly creditText: string;
  /** Même valeur que `copyrightNotice` du JSON-LD (ex. « © 2026 Axion IA SAS — Licence CC BY 4.0 »). */
  readonly copyrightNotice: string;
  /** URL de la licence (ex. https://creativecommons.org/licenses/by/4.0/). Absente si droits réservés. */
  readonly licenseUrl?: string;
  /** Tous droits réservés : ni `WebStatement`, mais `Marked` et `UsageTerms`. */
  readonly droitsReserves?: boolean;
  /** Texte de `UsageTerms` si droits réservés ; à défaut, « Tous droits réservés ». */
  readonly conditions?: string;
  /** Titulaire des droits (`plus:CopyrightOwner`), s'il doit être nommé à part du crédit. */
  readonly titulaire?: string;
  /** URL absolue de la fiche de l'image. */
  readonly ficheUrl: string;
  /** Créateur ; à défaut, `creditText`. */
  readonly createur?: string;
}

export function xmpBanque(c: CreditBanque): string {
  return [
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '<rdf:Description rdf:about=""',
    ' xmlns:dc="http://purl.org/dc/elements/1.1/"',
    ' xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"',
    ' xmlns:xmpRights="http://ns.adobe.com/xap/1.0/rights/"',
    ' xmlns:plus="http://ns.useplus.org/ldf/xmp/1.0/">',
    `<dc:creator><rdf:Seq><rdf:li>${echapper(c.createur ?? c.creditText)}</rdf:li></rdf:Seq></dc:creator>`,
    `<photoshop:Credit>${echapper(c.creditText)}</photoshop:Credit>`,
    alt("dc:rights", c.copyrightNotice),
    ...(c.droitsReserves || !c.licenseUrl
      ? [
          "<xmpRights:Marked>True</xmpRights:Marked>",
          alt("xmpRights:UsageTerms", c.conditions ?? "Tous droits réservés"),
        ]
      : [`<xmpRights:WebStatement>${echapper(c.licenseUrl)}</xmpRights:WebStatement>`]),
    ...(c.titulaire
      ? [
          `<plus:CopyrightOwner><rdf:Seq><rdf:li rdf:parseType="Resource"><plus:CopyrightOwnerName>${echapper(c.titulaire)}</plus:CopyrightOwnerName></rdf:li></rdf:Seq></plus:CopyrightOwner>`,
        ]
      : []),
    `<plus:Licensor><rdf:Seq><rdf:li rdf:parseType="Resource"><plus:LicensorURL>${echapper(c.ficheUrl)}</plus:LicensorURL></rdf:li></rdf:Seq></plus:Licensor>`,
    "</rdf:Description>",
    "</rdf:RDF>",
    "</x:xmpmeta>",
  ].join("");
}

/**
 * Fichier d'une image dont aucune licence n'est annoncée (faite par IA) : créateur, crédit et source
 * (la fiche). Ni `dc:rights`, ni `WebStatement`, ni `UsageTerms`, ni titulaire, ni concédant.
 */
export function xmpSansLicence(c: {
  readonly creditText: string;
  readonly ficheUrl: string;
  readonly createur?: string;
}): string {
  return [
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '<rdf:Description rdf:about=""',
    ' xmlns:dc="http://purl.org/dc/elements/1.1/"',
    ' xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/">',
    `<dc:creator><rdf:Seq><rdf:li>${echapper(c.createur ?? c.creditText)}</rdf:li></rdf:Seq></dc:creator>`,
    `<photoshop:Credit>${echapper(c.creditText)}</photoshop:Credit>`,
    `<photoshop:Source>${echapper(c.ficheUrl)}</photoshop:Source>`,
    "</rdf:Description>",
    "</rdf:RDF>",
    "</x:xmpmeta>",
  ].join("");
}

/** Même texte que `buildCopyrightNotice` (FR) de `image-seo.service.ts`. L'année est fournie. */
export function copyrightNoticeBanque(
  titulaire: string,
  annee: number,
  licence = "CC BY 4.0",
): string {
  return `© ${annee} ${titulaire} — Licence ${licence}`;
}
