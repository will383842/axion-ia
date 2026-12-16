"use client"; // use-client: lit ?depuis= dans l'adresse du navigateur (useSyncExternalStore) pour garder /contact statique

import { useSyncExternalStore } from "react";
import { UnifiedContactForm } from "@/components/forms/UnifiedContactForm";
import { SOURCE_CONTACT_DEFAUT, sourceContactDepuis } from "@/lib/equipe/source-contact";

const sansAbonnement = () => () => {};

function lireSource(): string {
  try {
    return sourceContactDepuis(new URLSearchParams(window.location.search).get("depuis"));
  } catch {
    return SOURCE_CONTACT_DEFAUT;
  }
}

/**
 * Formulaire de `/contact` qui garde le rattachement à la page d'un collaborateur
 * (`?depuis=equipe-<slug>`). Lu côté navigateur : la page `/contact` reste statique (ISR) et le
 * formulaire n'est pas remonté (rendu serveur = `/contact`).
 */
export function ContactFormDepuis() {
  const source = useSyncExternalStore(sansAbonnement, lireSource, () => SOURCE_CONTACT_DEFAUT);
  return <UnifiedContactForm source={source} />;
}
