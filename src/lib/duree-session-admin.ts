/**
 * `ADMIN_SESSION_MAX_HEURES` : entier de 1 à 720. Absente ou mal écrite : `null`
 * (30 jours d'inactivité, pas de durée maximale). Lisible côté Edge.
 */
export const HEURES_SESSION_PLAFOND = 720;

export function heuresSessionMax(): number | null {
  const heures = Number(process.env["ADMIN_SESSION_MAX_HEURES"]);
  return Number.isInteger(heures) && heures > 0 && heures <= HEURES_SESSION_PLAFOND ? heures : null;
}
