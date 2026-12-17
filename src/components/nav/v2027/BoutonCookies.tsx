"use client";
// use-client: rouvre le panneau de choix des cookies (état du consentement dans le navigateur).

import { resetAnalyticsConsent } from "@/components/analytics/CookieConsent";

/**
 * « Cookies » du pied de page : UN SEUL lien `<a href="/{locale}/cookies">`. Avec JavaScript, le clic est
 * intercepté : il rouvre le panneau de choix (RGPD art. 7.3 : retirer son consentement doit être aussi simple
 * que le donner) en effaçant le choix enregistré ; le panneau (`CookieConsent`) se ré-affiche aussitôt.
 * Sans JavaScript, le lien suit son `href` vers la page `/cookies` : aucun `<noscript>` nécessaire.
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
    <a
      href={repli}
      className="pd-lien-btn"
      data-cookies="rouvrir"
      aria-label={aria}
      onClick={(e) => {
        e.preventDefault();
        resetAnalyticsConsent();
      }}
    >
      {libelle}
    </a>
  );
}
