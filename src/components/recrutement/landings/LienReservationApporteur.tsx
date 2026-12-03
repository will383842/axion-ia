"use client";
// use-client: un seul gestionnaire de clic, pour tirer l'événement `Lead` du pixel Meta.
//
// Bouton « Réserver un rendez-vous en visio » des landings apporteur. Depuis la
// suppression du formulaire court (L5, PR 2744) et de la page merci, c'est le clic
// de réservation qui porte la conversion publicitaire : l'ancien `Lead` partait
// de `/apporteur-affaires/merci` et ne remontait plus rien.
//
// UN SEUL `Lead` par visite : la clé `sessionStorage` n'est posée qu'au tir. Elle n'est
// posée que si `window.fbq` existe ET que le consentement analytique est « accepted » ;
// sinon rien n'est tiré et la clé reste libre. Ce `Lead` = intention de réserver, pas
// une candidature. Aucune donnée personnelle : l'`eventID` est un UUID aléatoire.
// La navigation n'est JAMAIS empêchée (tout est dans un try/catch, pas de preventDefault).

import * as React from "react";
import Link from "next/link";
import { useAnalyticsConsent } from "@/components/analytics/CookieConsent";
import { trackMetaLead } from "@/lib/analytics/meta-pixel";

type Props = Omit<React.ComponentProps<typeof Link>, "onClick">;

export const CLE_LEAD_RESERVATION = "axion:lead-reservation-apporteur";

export function LienReservationApporteur(props: Props) {
  const consentement = useAnalyticsConsent();
  const surClic = React.useCallback(() => {
    try {
      if (consentement !== "accepted") return;
      if (typeof (window as unknown as { fbq?: unknown }).fbq !== "function") return;
      if (window.sessionStorage.getItem(CLE_LEAD_RESERVATION)) return;
      const id = globalThis.crypto.randomUUID();
      window.sessionStorage.setItem(CLE_LEAD_RESERVATION, "1");
      trackMetaLead(id);
    } catch {
      // une mesure manquée ne bloque jamais la réservation
    }
  }, [consentement]);
  return <Link {...props} onClick={surClic} />;
}
