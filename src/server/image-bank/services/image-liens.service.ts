// G9-14b — « Pour aller plus loin » : les liens d'une fiche de la galerie.
//
// Module pur. Une valeur lue en base n'est jamais crue : seuls passent les liens
// de la liste blanche `estLienAutorise` (offres, contact, implantations, villes
// indexées). Aucun agenda en ligne (`/appel`), aucun lien externe.

import { getVilleCore } from "@/content/villes/core";

import { estLienAutorise, LIENS, OFFRES } from "@/server/image-bank/reecriture/faits-autorises";
import { estFicheGrenoble, type ForbiddenClaimsContext } from "../utils/forbidden-claims";

export const LIENS_FICHE_MAX = 5;

export type LienFiche = { href: string; label: string };

const FORME_LIEN = /^\/fr\/[a-z0-9/-]+$/;

function libelleDe(href: string, fiche?: ForbiddenClaimsContext): string | null {
  const offre = Object.values(OFFRES).find((o) => o.lien === href);
  if (offre) return offre.nom;
  if (href === LIENS.contact) return "Nous écrire";
  if (href === LIENS.implantations) return "Partout en France";
  const ville = getVilleCore(href.split("/").pop() ?? "");
  // Grenoble n'est jamais citée hors de sa propre fiche.
  if (!ville || (ville.slug === "grenoble" && !estFicheGrenoble(fiche))) return null;
  return `Axion-IA.com à ${ville.nameFr}`;
}

/**
 * Les liens affichables d'une fiche : `[]` hors français ou si la valeur est invalide.
 * `fiche` est la fiche affichée ; sans elle, le lien de la page de Grenoble est écarté.
 */
export function liensDeFiche(
  valeur: unknown,
  locale: string,
  fiche?: ForbiddenClaimsContext,
): LienFiche[] {
  if (locale !== "fr" || !Array.isArray(valeur)) return [];
  const vus = new Set<string>();
  const liens: LienFiche[] = [];
  for (const brut of valeur) {
    if (liens.length >= LIENS_FICHE_MAX) break;
    if (typeof brut !== "string" || vus.has(brut)) continue;
    if (!FORME_LIEN.test(brut) || brut.includes("//") || !estLienAutorise(brut)) continue;
    const label = libelleDe(brut, fiche);
    if (!label) continue;
    vus.add(brut);
    liens.push({ href: brut, label });
  }
  return liens;
}
