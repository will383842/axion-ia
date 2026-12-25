import * as Sentry from "@sentry/nextjs";

/**
 * Émet un événement Sentry « sans contexte » : scope isolé, utilisateur retiré, et un processeur qui
 * supprime `request`, `user` et `breadcrumbs` de l'événement final (la saisie de rattrapage de la
 * console, les coordonnées et les traces de navigation n'y figurent jamais).
 *
 * Ne lève jamais : une panne de la trace ne change aucune décision métier de l'appelant.
 * `emettre` reçoit le module Sentry ; il doit y faire UN appel (captureMessage ou captureException).
 */
export function emettreSansContexte(emettre: (sentry: typeof Sentry) => void): void {
  try {
    Sentry.withScope((scope) => {
      scope.setUser(null);
      scope.addEventProcessor((evenement) => {
        delete evenement.request;
        delete evenement.user;
        delete evenement.breadcrumbs;
        return evenement;
      });
      emettre(Sentry);
    });
  } catch {
    // Trace interne : jamais bloquante.
  }
}
