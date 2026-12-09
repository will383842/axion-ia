"use client";
// use-client: rouvre le panneau de choix des cookies (état du consentement dans le navigateur).

import { resetAnalyticsConsent } from "@/components/analytics/CookieConsent";

/**
 * « Cookies » du pied de page : UN SEUL lien pour les cookies, et c'est un bouton qui rouvre le panneau de
 * choix (RGPD art. 7.3 : retirer son consentement doit être aussi simple que le donner).
 *
 * Il efface le choix enregistré ; le panneau (`CookieConsent`, déjà dans la page) se ré-affiche aussitôt.
 * Repli sans JavaScript : la page `/cookies` (`data-repli`), rendue juste à côté dans `<noscript>` par le pied.
 */
export function BoutonCookies({
  libelle,
  aria,
  repli,
}: {
  libelle: string;
  aria: string;
  repli: string;
}) {
  return (
    <button
      type="button"
      className="pd-lien-btn"
      data-cookies="rouvrir"
      data-repli={repli}
      aria-label={aria}
      onClick={() => resetAnalyticsConsent()}
    >
      {libelle}
    </button>
  );
}
