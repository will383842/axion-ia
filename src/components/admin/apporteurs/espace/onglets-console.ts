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

/** `undefined` ou `[]` : l'accueil. Un segment inconnu, ou plus d'un segment : `null` (404). */
export function ongletDepuisSegments(segments: readonly string[] | undefined): Onglet | null {
  if (!segments || segments.length === 0) return "accueil";
  if (segments.length > 1) return null;
  const seg = segments[0] ?? "";
  return Object.prototype.hasOwnProperty.call(SEGMENTS, seg) ? (SEGMENTS[seg] ?? null) : null;
}
