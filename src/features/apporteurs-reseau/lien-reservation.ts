import { SITE_URL } from "@/lib/site-url";
import { lienDuCalendrier } from "@/server/calendly/choix-rendez-vous";

import {
  codeDepuisEmplacement,
  depuisDeclaration,
  normaliserCodeReservation,
} from "./code-reservation";

/** L'adresse publique du lien personnel : `https://axion-ia.com/rdv/<code>`. */
export function urlLienReservation(code: string): string {
  return `${SITE_URL.replace(/\/+$/, "")}/rdv/${code}`;
}

/**
 * PURE : la cible (chemin relatif) de `/rdv/<code>`. Un code conforme part vers le calendrier du Diagnostic avec
 * `depuis=decl-<code>` ; tout autre texte (code inconnu, mal formé, segments en trop) mène au même calendrier SANS
 * emplacement : une personne qui clique ne tombe jamais sur une erreur, et rien ne distingue un code vrai d'un faux.
 */
export function cibleLienReservation(segments: readonly string[]): string {
  const code = segments.length === 1 ? normaliserCodeReservation(segments[0]) : null;
  return lienDuCalendrier("fr", "diagnostic", code ? depuisDeclaration(code) : null);
}

export { codeDepuisEmplacement };
