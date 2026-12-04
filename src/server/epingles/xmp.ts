/**
 * Crédit écrit dans le fichier : XMP / IPTC (plan § 4.7). Fonction PURE : aucune lecture, aucune
 * horloge, aucune année en dur, aucun `DigitalSourceType`, aucune donnée de GPS ni d'appareil.
 *
 * Sharp retire toutes les métadonnées (voulu pour le GPS) ; le crédit est donc réécrit après ce
 * retrait, une seule fois, à l'import, sur chaque variante (`ImportInput.xmp`).
 */
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import type { Source } from "./contrat";
import { licenceDe, type Personne } from "./licence";

/**
 * Caractères interdits en XML 1.0 : contrôles (hors tab, LF, CR), U+FFFE, U+FFFF et demi-paires
 * de substitution (une moitié d'émoji coupée). Un seul d'entre eux rend le paquet XMP illisible.
 */
const INTERDITS_XML =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

export const echapper = (s: string): string =>
  s
    .replace(INTERDITS_XML, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

export const alt = (balise: string, valeur: string): string =>
  `<${balise}><rdf:Alt><rdf:li xml:lang="x-default">${echapper(valeur)}</rdf:li></rdf:Alt></${balise}>`;

export function xmpCredit(source: Source, personne: Personne): string {
  const lic = licenceDe(source, personne);
  const maison = IDENTITE_LEGALE.legalName;
  let createur: string;
  let credit: string;
  let droits: string;
  let licensor: string;
  if (source.genre === "tiers") {
    createur = `${source.photographe} ; ${maison}`;
    credit = `Photo : ${source.photographe} / Unsplash`;
    droits = `© ${source.photographe} — licence Unsplash`;
    licensor = source.urlPhoto;
  } else {
    createur = maison;
    credit = maison;
    droits =
      lic.licenseType === "all-rights-reserved"
        ? `© ${maison} — tous droits réservés`
        : `© ${maison} — CC BY 4.0`;
    licensor = lic.licenseUrl;
  }
  return [
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '<rdf:Description rdf:about=""',
    ' xmlns:dc="http://purl.org/dc/elements/1.1/"',
    ' xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"',
    ' xmlns:xmpRights="http://ns.adobe.com/xap/1.0/rights/"',
    ' xmlns:plus="http://ns.useplus.org/ldf/xmp/1.0/">',
    `<dc:creator><rdf:Seq><rdf:li>${echapper(createur)}</rdf:li></rdf:Seq></dc:creator>`,
    `<photoshop:Credit>${echapper(credit)}</photoshop:Credit>`,
    alt("dc:rights", droits),
    `<xmpRights:WebStatement>${echapper(lic.licenseUrl)}</xmpRights:WebStatement>`,
    `<plus:Licensor><rdf:Seq><rdf:li rdf:parseType="Resource"><plus:LicensorURL>${echapper(licensor)}</plus:LicensorURL></rdf:li></rdf:Seq></plus:Licensor>`,
    "</rdf:Description>",
    "</rdf:RDF>",
    "</x:xmpmeta>",
  ].join("");
}
