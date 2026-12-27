/**
 * Réseau d'apporteurs — l'interrupteur de « Vérifier une entreprise » (V3-02 à V3-04).
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_VERIFIER_ENABLED` vaut exactement "true".
 * Lu à chaque appel, côté serveur seulement. Coolify pilote l'allumage ; le code ne le pose jamais.
 */
export function verifierActif(): boolean {
  return process.env.APPORTEUR_VERIFIER_ENABLED === "true";
}

export const PLAFOND_PAR_JOUR_DEFAUT = 15;

/** Vérifications d'une MÊME entreprise permises à un apporteur sur 24 h. */
export const PLAFOND_PAR_ENTREPRISE_PAR_JOUR = 3;

/** Vérifications permises par apporteur sur 24 h : `APPORTEUR_VERIFIER_PLAFOND`, sinon 15. */
export function plafondVerifications(): number {
  const n = Number(process.env.APPORTEUR_VERIFIER_PLAFOND);
  return Number.isInteger(n) && n > 0 ? n : PLAFOND_PAR_JOUR_DEFAUT;
}
