/**
 * Réseau d'apporteurs — l'interrupteur de la règle « la réservation suffit » (contrat 2.11, lot 5b).
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEURS_RESERVATION_SUFFIT` vaut exactement "true"
 * (« TRUE », « 1 », « true » entouré d'espaces : éteint). Lu à CHAQUE appel, jamais figé à
 * l'import : le site et le worker suivent la valeur de leur propre conteneur.
 *
 * ⚠️ Côté SERVEUR seulement (site ET worker : la validation automatique tourne dans l'enrichissement
 * Calendly du worker). Pas de `server-only` : importé par un composant client, il rendrait toujours
 * `false`, sans erreur (variable non `NEXT_PUBLIC_`).
 *
 * Éteint, rien ne change : aucune ligne « reservation » n'est écrite, aucune validation par la
 * réservation n'a lieu. Elle s'ajoute à `APPORTEURS_VALIDATION_RDV` (qui doit rester allumé) et à la
 * mise en service du contrat 2.11 (`CONTRAT_VERSION`).
 *
 * ⛔ Fenêtre app/worker (AGENTS.md, D8b) : n'allumer qu'une fois site ET worker en ligne sur un commit
 * qui contient ce lot ; les lecteurs de la valeur « reservation » sont partis au lot 5a.
 */
export function reservationSuffitActive(): boolean {
  return process.env.APPORTEURS_RESERVATION_SUFFIT === "true";
}
