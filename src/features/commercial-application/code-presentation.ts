/**
 * Le code « présenté par » porté par l'adresse de la page (`?presente-par=…`). Rien n'est posé dans le navigateur
 * (ni cookie, ni stockage) : l'adresse seule le porte.
 */

import { after } from "next/server";

import {
  enregistrerPresentation,
  PARAMETRE_PRESENTATION,
  type CandidaturePresentee,
} from "@/features/apporteurs-reseau/presentation-lien";

/** `adresse` : une adresse entière (en-tête `referer`) ou une requête seule (`?…`). Sans code : `null`. */
export function codeDeLAdresse(adresse: string | null | undefined): string | null {
  if (!adresse) return null;
  try {
    // La base ne sert qu'à lire une requête seule ; elle n'est jamais contactée.
    return new URL(adresse, "https://exemple.invalid").searchParams.get(PARAMETRE_PRESENTATION);
  } catch {
    return null;
  }
}

/**
 * Enregistre « présenté par » APRÈS la réponse : une base lente ne fait jamais attendre la candidature, ni ses
 * e-mails. `enregistrerPresentation` ne lève jamais. Hors d'une requête (`after` refuse), l'écriture part détachée.
 */
export function presenterApresLaReponse(c: CandidaturePresentee): void {
  try {
    after(() => enregistrerPresentation(c));
  } catch {
    void enregistrerPresentation(c);
  }
}
