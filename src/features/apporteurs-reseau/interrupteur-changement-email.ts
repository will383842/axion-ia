/**
 * Changement d'adresse e-mail d'un apporteur : l'INTERRUPTEUR (décision 8 du plan 2026-12-12).
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_CHANGEMENT_EMAIL_ENABLED` vaut exactement « true ». Lu à CHAQUE
 * appel, jamais figé à l'import. Côté serveur seulement (conteneur de l'application) : la variable n'est pas
 * `NEXT_PUBLIC_`. Allumé en production seulement après le test de bout en bout et l'audit Opus.
 */

export function changementEmailActif(): boolean {
  return process.env.APPORTEUR_CHANGEMENT_EMAIL_ENABLED === "true";
}
