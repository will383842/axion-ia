/**
 * Réseau d'apporteurs — l'interrupteur de l'ANNONCE d'un challenge par e-mail (fiche A4).
 * Ouvre : l'étape « annonce-challenge » du passage quotidien (worker) ; le site le lira à la
 * publication (fiche A5).
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_CHALLENGES_ANNONCE_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel. Éteint : aucun e-mail d'annonce ne peut partir. À poser sur le site ET le worker
 * (voir `docs/runbooks/allumer-le-reseau-d-apporteurs.md`).
 */
export function challengesAnnonceActifs(): boolean {
  return process.env.APPORTEUR_CHALLENGES_ANNONCE_ENABLED === "true";
}
