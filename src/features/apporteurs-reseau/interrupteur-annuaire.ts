/**
 * Réseau d'apporteurs — l'interrupteur de l'annuaire des entreprises (V4-05).
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_ANNUAIRE_ENABLED` vaut exactement "true".
 * Lu à chaque appel, côté serveur seulement. Coolify pilote l'allumage ; le code ne le pose jamais.
 */
export function annuaireActif(): boolean {
  return process.env.APPORTEUR_ANNUAIRE_ENABLED === "true";
}

export const PLAFOND_DEMANDES_PAR_JOUR_DEFAUT = 400;

/** Demandes permises par apporteur sur 24 h : `APPORTEUR_ANNUAIRE_PLAFOND`, sinon 400. */
export function plafondDemandesAnnuaire(): number {
  const n = Number(process.env.APPORTEUR_ANNUAIRE_PLAFOND);
  return Number.isInteger(n) && n > 0 ? n : PLAFOND_DEMANDES_PAR_JOUR_DEFAUT;
}
