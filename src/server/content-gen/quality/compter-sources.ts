/**
 * Nombre de sources externes retenu par la porte de complétude.
 *
 * Le catalogue interne (`detectHallucinations`) ne connaît que des adresses exactes : le BOAMP,
 * la DGCCRF ou service-public.fr n'y sont pas, et un article qui les cite était compté « 0 sur 2 ».
 * Quand une PERSONNE a approuvé l'article (elle a vu ses liens), les sites officiels ou de
 * référence (`computeTrustTier`) comptent aussi, une fois par adresse. Sans approbation humaine,
 * rien ne change : seul le catalogue fait foi, car une IA peut inventer une adresse.
 * Fonction pure, sans appel réseau.
 */

import { computeTrustTier } from "../links/trust-tier";
import { detectHallucinations } from "@/data/external-links/helpers";

export function compterSourcesCitees(bodyHtml: string, approuveParUnHumain: boolean): number {
  const { valid, hallucinated } = detectHallucinations(bodyHtml);
  if (!approuveParUnHumain) return valid.length;
  const reconnues = new Set(hallucinated.filter(estSiteDeReference));
  return valid.length + reconnues.size;
}

function estSiteDeReference(url: string): boolean {
  try {
    const niveau = computeTrustTier(new URL(url).hostname);
    return niveau === "official" || niveau === "high";
  } catch {
    return false;
  }
}
