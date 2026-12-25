/**
 * Nombre de sources externes retenu par la porte de complétude.
 *
 * Le catalogue interne (`detectHallucinations`) ne connaît que des adresses exactes : le BOAMP,
 * la DGCCRF ou service-public.fr n'y sont pas, et un article qui les cite était compté « 0 sur 2 ».
 * Quand une PERSONNE a approuvé l'article, les sites officiels ou de référence
 * (`computeTrustTier`) comptent aussi, une fois par page (voir `pageDeReference`).
 * Sans approbation humaine, rien ne change : seul le catalogue fait foi, car une IA peut
 * inventer une adresse.
 * Fonction pure, sans appel réseau.
 */

import { computeTrustTier } from "../links/trust-tier";
import { detectHallucinations } from "@/data/external-links/helpers";

export function compterSourcesCitees(bodyHtml: string, approuveParUnHumain: boolean): number {
  const { valid, hallucinated } = detectHallucinations(bodyHtml);
  if (!approuveParUnHumain) return valid.length;
  const pages = new Set(hallucinated.map(pageDeReference).filter((p) => p !== null));
  return valid.length + pages.size;
}

/**
 * Page citée, sans `www.`, barre finale, paramètres ni ancre : deux écritures de la même page ne
 * font qu'une source. `null` si l'adresse est illisible ou si le site n'est pas de référence.
 */
function pageDeReference(url: string): string | null {
  try {
    const { hostname, pathname } = new URL(url);
    const niveau = computeTrustTier(hostname);
    if (niveau !== "official" && niveau !== "high") return null;
    return hostname.replace(/^www\./, "") + pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

/** Source comptée pour la porte : 0 pour une actualité sans lien source, sinon le comptage réel. */
export function compterSourcesPourPorte(
  sourceActualiteAbsente: boolean,
  bodyHtml: string,
  approuveParUnHumain: boolean,
): number {
  return sourceActualiteAbsente ? 0 : compterSourcesCitees(bodyHtml, approuveParUnHumain);
}
