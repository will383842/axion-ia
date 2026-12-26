/**
 * Règles PURES des trois e-mails de réservation, lues par l'émetteur (`emails-reservation.ts`) et par la
 * relecture au départ (`relecture-au-depart.ts`). ⚠️ Sur le trajet du worker : aucun import.
 */

/** ABSENT = ÉTEINT, allumé seulement par la valeur exacte « true », relu à chaque appel (site ET worker). */
export const emailsReservationActifs = (): boolean =>
  process.env.APPORTEURS_DECLARATION_EMAILS_ENABLED === "true";

/** « 24 janvier 2027 », heure de Paris. */
export function dateEnClairParis(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
}
