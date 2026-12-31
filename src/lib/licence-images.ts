/**
 * Licence des images du site — constantes partagées (lot S-3 du plan « images d'épingle sur les
 * pages », décision D2).
 *
 * Module tier-0 : aucune dépendance lourde. La page « Mentions légales » pose l'ancre, le JSON-LD
 * `ImageObject` des infographies la cite comme `acquireLicensePage`, et la légende visible renvoie
 * vers les mêmes licences d'origine.
 */
import { SITE_URL } from "@/lib/site-url";

/** Ancre de la section « Licence des images » dans les mentions légales. */
export const ANCRE_LICENCE_IMAGES = "licence-des-images";

/** Page qui porte la section (les CGV ne disent rien de la licence des images). */
export const CHEMIN_LICENCE_IMAGES = "/fr/mentions-legales";

export const URL_LICENCE_CC_BY_4 = "https://creativecommons.org/licenses/by/4.0/";
export const URL_LICENCE_UNSPLASH_SITE = "https://unsplash.com/license";

/** URL absolue de la section « Licence des images ». */
export function urlLicenceDesImages(): string {
  return `${SITE_URL.replace(/\/+$/, "")}${CHEMIN_LICENCE_IMAGES}#${ANCRE_LICENCE_IMAGES}`;
}

/** Page de contact : `acquireLicensePage` des images « tous droits réservés » (réutilisation sur demande). */
export function urlContactLicenceImages(): string {
  return `${SITE_URL.replace(/\/+$/, "")}/fr/contact`;
}
