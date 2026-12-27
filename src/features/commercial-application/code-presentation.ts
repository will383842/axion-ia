/**
 * Le code « présenté par » porté par l'adresse de la page (`?presente-par=…`). Rien n'est posé dans le navigateur
 * (ni cookie, ni stockage) : l'adresse seule le porte.
 */

import { PARAMETRE_PRESENTATION } from "@/features/apporteurs-reseau/presentation-lien";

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
