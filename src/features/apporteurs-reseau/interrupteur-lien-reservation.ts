/**
 * Réseau d'apporteurs — l'interrupteur du lien de réservation personnel d'une déclaration
 * (`/rdv/<code>`, bloc « Donnez-lui envie de réserver une visio », motif de rapprochement
 * `lien_declaration`).
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEURS_LIEN_RESERVATION_ENABLED` vaut exactement
 * "true". Lu à CHAQUE appel, jamais figé à l'import. Cible : le SITE et le WORKER (le rapprochement).
 * Éteint : aucun code n'est fabriqué, `/rdv/…` ne répond rien, le rapprochement ignore le lien.
 */
export function lienReservationActif(): boolean {
  return process.env.APPORTEURS_LIEN_RESERVATION_ENABLED === "true";
}
