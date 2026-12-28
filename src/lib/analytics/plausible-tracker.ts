// Plausible custom-event tracker — helper pur (no JSX, no React).
//
// Extrait de `src/components/analytics/Plausible.tsx` pour respecter
// la frontière module : `src/lib/**` ne doit pas importer depuis
// `src/components/**`. Voir doctrine `no-restricted-imports`
// (eslint.config.mjs A3.2). Le composant `<Plausible />` re-export
// ce helper pour préserver l'API publique historique.

/**
 * Track event custom Plausible côté client.
 * Usage : trackEvent("Booking Submitted", { props: { intervention: "audit" } });
 */
export function trackEvent(
  name: string,
  options?: { props?: Record<string, string | number> },
): void {
  if (typeof window === "undefined") return;
  const plausible = (window as unknown as { plausible?: (n: string, o?: unknown) => void })
    .plausible;
  if (typeof plausible === "function") {
    plausible(name, options);
  }
}

/**
 * Le même événement, sans la requête de l'adresse. Plausible lit `location.href`
 * pendant l'appel : la requête est retirée le temps de celui-ci, puis remise.
 *
 * La méthode NATIVE est appelée : Next remplace `history.replaceState` par la
 * sienne, qui préviendrait le routeur pour rien.
 */
export function trackEventSansRequete(name: string, props: Record<string, string>): void {
  if (typeof window === "undefined") return;
  const { pathname, href } = window.location;
  const poser = (url: string) =>
    History.prototype.replaceState.call(window.history, window.history.state, "", url);
  try {
    poser(pathname);
    trackEvent(name, { props });
  } catch {
    // Une mesure ne gêne jamais un dépôt.
  } finally {
    poser(href);
  }
}
