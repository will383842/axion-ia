/**
 * Réseau d'apporteurs — l'interrupteur de l'outil « commission de test 1 € » de la console.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_COMMISSION_TEST_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel, jamais figé à l'import. Cible : le SITE (console). Lu directement dans
 * `process.env`, comme les autres interrupteurs de la famille (aucune déclaration obligatoire).
 */
export function commissionTestActive(): boolean {
  return process.env.APPORTEUR_COMMISSION_TEST_ENABLED === "true";
}
