/**
 * Interrupteurs de la chaîne éditoriale : TOUT est éteint par défaut (conception § 10, § 12).
 * Interrupteur général `CONTENT_CHAINE_EDITORIALE` et un interrupteur par rôle
 * `CONTENT_CHAINE_ROLE_<ROLE>`. Exactement « true », relu à chaque appel (comme
 * `CONTENT_GEN_BLOG_CLAUDE`). Aucun rôle n'est aujourd'hui branché sur la publication : l'orchestration
 * (C10) devra appeler `exigerChaineAllumee()` avant tout appel de rôle.
 */

import type { RoleChaine } from "./commun";

export const INTERRUPTEUR_CHAINE = "CONTENT_CHAINE_EDITORIALE";
/**
 * Thèmes agrégés des demandes reçues (R1, source n° 2) : source à qualifier avec Will.
 * Éteinte par défaut ; seule la valeur exacte « true » l'allume. Tant qu'elle est éteinte,
 * aucun thème n'entre dans un prompt et la source est annoncée « indisponible ».
 */
export const INTERRUPTEUR_THEMES_AGREGES = "CONTENT_CHAINE_THEMES_AGREGES";

export class ChaineEteinteError extends Error {
  constructor(message = "Chaîne éditoriale éteinte (interrupteur général)") {
    super(message);
    this.name = "ChaineEteinteError";
  }
}

export function chaineAllumee(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env[INTERRUPTEUR_CHAINE] === "true";
}

export function exigerChaineAllumee(): void {
  if (!chaineAllumee()) throw new ChaineEteinteError();
}

/** Un rôle tourne seulement si l'interrupteur général ET le sien valent « true ». */
export function roleAllume(
  role: RoleChaine,
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return chaineAllumee(env) && env[`CONTENT_CHAINE_ROLE_${role.toUpperCase()}`] === "true";
}

/** Source « thèmes agrégés » : éteinte par défaut, décision de Will à venir. */
export function themesAgregesActives(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env[INTERRUPTEUR_THEMES_AGREGES] === "true";
}

/** Même lecture que la porte (`observation.ts`) : seul « true » autorise à citer un financeur public. */
export function financementPublicAutorise(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["OF_PUBLIC_DISCLOSURE_ENABLED"] === "true";
}
