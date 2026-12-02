/**
 * Réseau d'apporteurs — l'interrupteur de la demande de Kbis AUTOMATIQUE (chantier #39, PR 4).
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEURS_KBIS_AUTO` vaut exactement "true"
 * (« TRUE », « 1 », « true » entouré d'espaces : éteint). Lu à CHAQUE appel, jamais figé à
 * l'import : le worker suit la valeur de son propre conteneur.
 *
 * ⚠️ Lu dans le WORKER (le passage horaire `reseau-facturation`), sans `server-only` : importé par
 * un composant client, il rendrait toujours `false`, sans erreur (variable non `NEXT_PUBLIC_`).
 *
 * ⛔ Fenêtre app/worker (AGENTS.md) : le gabarit `apporteur-kbis-a-deposer` doit être EN LIGNE sur le
 * worker (PR 1) avant l'allumage. Il porte un `gabaritRepli` sûr pour un rerun tardif.
 */
export function kbisAutoActif(): boolean {
  return process.env.APPORTEURS_KBIS_AUTO === "true";
}
