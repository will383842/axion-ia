/**
 * Licence et crédit d'une image d'épingle (plan § 2.3, table « Licence selon la source »).
 *
 * Renvoie TOUJOURS les six champs : la réception écrit toutes les colonnes à chaque fois, pour
 * que les valeurs par défaut de `ImageAsset` (CC BY 4.0, « Axion-IA ») ne s'appliquent jamais
 * par oubli. Une image de tiers n'est JAMAIS déclarée CC BY 4.0 ni « Axion détenteur ».
 */
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import { SITE_URL } from "@/lib/site-url";
import type { Source } from "./contrat";

export type Personne = "aucune" | "williams";

export interface LicenceImage {
  licenseType: "cc-by-4.0" | "all-rights-reserved" | "unsplash";
  licenseUrl: string;
  copyrightHolder: string;
  photographerName: string | null;
  photographerUrl: string | null;
  sourceUrl: string | null;
}

export const URL_LICENCE_CC_BY = "https://creativecommons.org/licenses/by/4.0/";
export const URL_LICENCE_UNSPLASH = "https://unsplash.com/license";
/**
 * Page de licence du site, utilisée pour « tous droits réservés » : la section « Licence des
 * images » des mentions légales (ancre `#licence-des-images`, plan § 4.1), pas la page entière.
 */
export function urlLicenceSite(): string {
  return `${SITE_URL.replace(/\/+$/, "")}/fr/mentions-legales#licence-des-images`;
}

export function licenceDe(source: Source, personne: Personne): LicenceImage {
  if (source.genre === "tiers") {
    return {
      licenseType: "unsplash",
      licenseUrl: URL_LICENCE_UNSPLASH,
      copyrightHolder: source.photographe,
      photographerName: source.photographe,
      // Le contrat ne porte qu'une URL de photo : c'est aussi la page où figure le photographe.
      photographerUrl: source.urlPhoto,
      sourceUrl: source.urlPhoto,
    };
  }
  const detenteur = IDENTITE_LEGALE.legalName;
  if (personne === "williams") {
    return {
      licenseType: "all-rights-reserved",
      licenseUrl: urlLicenceSite(),
      copyrightHolder: detenteur,
      photographerName: null,
      photographerUrl: null,
      sourceUrl: null,
    };
  }
  return {
    licenseType: "cc-by-4.0",
    licenseUrl: URL_LICENCE_CC_BY,
    copyrightHolder: detenteur,
    photographerName: null,
    photographerUrl: null,
    sourceUrl: null,
  };
}
