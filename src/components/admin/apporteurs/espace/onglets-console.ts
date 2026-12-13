// Les onglets de la vue console de l'espace d'un apporteur (plan ACCES-ESPACE-APPORTEUR, lot 6).
// Module pur : l'adresse `…/espace/<segment>` désigne UN onglet, ou aucun (404).
// Les segments sont ceux que le cadre de l'espace met dans ses liens (`SUFFIXES`).

import type { Onglet } from "@/app/apporteur/dossier/[id]/[jeton]/textes-espace";

const SEGMENTS: Readonly<Record<string, Onglet>> = {
  accueil: "accueil",
  entreprises: "entreprises",
  "ma-page": "mapage",
  "mes-commissions": "commissions",
  stats: "stats",
  challenge: "challenge",
  documents: "documents",
  supports: "supports",
  factures: "factures",
  aide: "aide",
};

/** `…/espace/supports/kit-reseaux` : le kit réseaux, sous-page de l'onglet Supports. */
export function estKitReseaux(segments: readonly string[] | undefined): boolean {
  return segments?.length === 2 && segments[0] === "supports" && segments[1] === "kit-reseaux";
}

/** `undefined` ou `[]` : l'accueil. Un segment inconnu, ou plus d'un segment : `null` (404). */
export function ongletDepuisSegments(segments: readonly string[] | undefined): Onglet | null {
  if (!segments || segments.length === 0) return "accueil";
  if (estKitReseaux(segments)) return "supports";
  if (segments.length > 1) return null;
  const seg = segments[0] ?? "";
  return Object.prototype.hasOwnProperty.call(SEGMENTS, seg) ? (SEGMENTS[seg] ?? null) : null;
}

/**
 * « Voir en tant que » : le sous-chemin de l'espace RÉEL correspondant à l'adresse console
 * (`""` : l'accueil ; `null` : 404). Les segments viennent de la liste fermée ci-dessus.
 */
export function sousCheminEspace(segments: readonly string[] | undefined): string | null {
  const onglet = ongletDepuisSegments(segments);
  if (!onglet) return null;
  if (estKitReseaux(segments)) return "supports/kit-reseaux";
  return onglet === "accueil" ? "" : (segments?.[0] ?? "");
}
