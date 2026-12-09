/**
 * Attendus PURS de la garde « fil d'Ariane et annonce » (N11). Aucune lecture, aucune écriture.
 *
 * - Fil d'Ariane : tout contenu publié suivi par V5-1 en porte un (un seul) ; l'épingle peut cibler
 *   n'importe quelle page, dont l'accueil : zéro fil toléré, deux jamais.
 * - Annonce (JobPosting) : présente SI ET SEULEMENT SI l'offre est ouverte (`SLUGS_OFFRES_OUVERTES`)
 *   ou s'il s'agit de `/fr/devenir-commercial-ia`. ⚠️ Si la règle de l'offre « vivier » change (PR N0b),
 *   c'est ICI, et seulement ici, qu'il faut l'adapter.
 */
import { SLUGS_OFFRES_OUVERTES } from "@/lib/careers/offre-ouverte";

import type { TypePublication } from "./types";

export const TYPES_SANS_FIL_ATTENDU: readonly TypePublication[] = ["epingle"];

export function filAttendu(type: TypePublication): boolean {
  return !TYPES_SANS_FIL_ATTENDU.includes(type);
}

/**
 * `true` / `false` : une annonce doit / ne doit pas être balisée sur ce chemin ;
 * `null` : la page n'est pas une offre (aucun contrôle).
 */
export function annonceAttendue(
  chemin: string,
  ouvertes: ReadonlySet<string> = SLUGS_OFFRES_OUVERTES,
): boolean | null {
  const p = chemin.length > 1 ? chemin.replace(/\/+$/, "") : chemin;
  if (/^\/(?:fr|en)\/devenir-commercial-ia$/.test(p)) return true;
  const m = /^\/(?:fr|en)\/carrieres\/([^/]+)$/.exec(p);
  return m ? ouvertes.has(m[1] as string) : null;
}
