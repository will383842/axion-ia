/**
 * Attendus PURS de la garde « fil d'Ariane et annonce » (N11). Aucune lecture, aucune écriture.
 *
 * - Fil d'Ariane : tout contenu publié suivi par V5-1 en porte un (un seul) ; l'épingle peut cibler
 *   n'importe quelle page, dont l'accueil : zéro fil toléré, deux jamais.
 * - Annonce (JobPosting) : toujours attendue sur une offre explicitement ouverte (`SLUGS_OFFRES_OUVERTES`)
 *   et sur `/fr/devenir-commercial-ia`. Depuis N0b (#3386, décision du 09/12/2026), toute autre offre
 *   /carrieres publiée, non pourvue, tier 1 et non expirée (vivier compris) porte AUSSI un JobPosting :
 *   le chemin seul ne dit pas si elle en doit un (tier et expiration sont en base), donc AUCUN attendu
 *   (`null`) : jamais de fausse alerte `annonce_balisee_a_tort` sur un vivier.
 */
import { SLUGS_OFFRES_OUVERTES } from "../adaptateur/axion-lib-careers-offre-ouverte";

import type { TypePublication } from "./types";

export const TYPES_SANS_FIL_ATTENDU: readonly TypePublication[] = ["epingle"];

export function filAttendu(type: TypePublication): boolean {
  return !TYPES_SANS_FIL_ATTENDU.includes(type);
}

/**
 * `true` : une annonce doit être balisée sur ce chemin ;
 * `null` : aucun attendu (page hors offres, ou offre dont le chemin seul ne tranche pas).
 */
export function annonceAttendue(
  chemin: string,
  ouvertes: ReadonlySet<string> = SLUGS_OFFRES_OUVERTES,
): boolean | null {
  const p = chemin.length > 1 ? chemin.replace(/\/+$/, "") : chemin;
  if (/^\/(?:fr|en)\/devenir-commercial-ia$/.test(p)) return true;
  const m = /^\/(?:fr|en)\/carrieres\/([^/]+)$/.exec(p);
  return m && ouvertes.has(m[1] as string) ? true : null;
}
