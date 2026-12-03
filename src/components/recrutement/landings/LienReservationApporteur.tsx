"use client";
// use-client: un seul gestionnaire de clic, pour tirer l'événement `Lead` du pixel Meta.
//
// Bouton « Réserver un rendez-vous en visio » des landings apporteur. Depuis la
// suppression du formulaire court (L5, PR 2744) et de la page merci, c'est le clic
// de réservation qui porte la conversion publicitaire : l'ancien `Lead` partait
// de `/apporteur-affaires/merci` et ne remontait plus rien.
//
// Léger : un `<Link>` et un `onClick`, aucune dépendance de plus dans le chargement
// de la page. `trackMetaLead` est un no-op sans `window.fbq` : pas de consentement,
// pas de pixel, pas d'événement (route hors tunnel comprise). Aucune donnée
// personnelle : l'`eventID` est un UUID aléatoire propre au clic.

import * as React from "react";
import Link from "next/link";
import { trackMetaLead } from "@/lib/analytics/meta-pixel";

type Props = Omit<React.ComponentProps<typeof Link>, "onClick">;

export function LienReservationApporteur(props: Props) {
  const surClic = React.useCallback(() => {
    try {
      trackMetaLead(globalThis.crypto.randomUUID());
    } catch {
      // une mesure manquée ne bloque jamais la réservation
    }
  }, []);
  return <Link {...props} onClick={surClic} />;
}
