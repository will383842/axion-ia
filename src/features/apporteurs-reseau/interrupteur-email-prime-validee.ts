/**
 * E-mail « votre prime est validée » à l'apporteur. ABSENT = ÉTEINT : allumé SEULEMENT si
 * `APPORTEURS_EMAIL_PRIME_VALIDEE_ENABLED` vaut exactement "true", sur le site (le worker ne décide de rien,
 * il rend le gabarit). Lu à CHAQUE appel. À n'allumer qu'une fois le worker en ligne avec ce gabarit.
 */
export function emailPrimeValideeActif(): boolean {
  return process.env.APPORTEURS_EMAIL_PRIME_VALIDEE_ENABLED === "true";
}
