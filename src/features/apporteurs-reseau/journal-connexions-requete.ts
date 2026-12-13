import "server-only";

/**
 * Note une connexion à partir de la requête EN COURS (en-têtes lus ici). Ne lève JAMAIS :
 * ni une lecture d'en-têtes impossible, ni une panne du journal ne doivent casser l'espace
 * de l'apporteur. L'IP reste en mémoire : `noterConnexion` la hache avant d'écrire.
 */

import { headers } from "next/headers";

import { entreeDepuisEntetes, noterConnexion } from "./journal-connexions";
import type { EvenementConnexion } from "./journal-connexions-regles";

export type EntetesLus = ReturnType<typeof entreeDepuisEntetes>;

/** À appeler PENDANT le rendu : `headers()` n'est pas lisible dans le rappel de `after()`. */
export async function lireEntetesDeLaRequete(): Promise<EntetesLus> {
  try {
    return entreeDepuisEntetes(await headers());
  } catch {
    return { ip: null, ua: null, pays: null, ville: null };
  }
}

export async function noterAvecEntetes(
  apporteurId: string,
  evenement: EvenementConnexion,
  versionLien: number | null,
  entetes: EntetesLus,
): Promise<void> {
  try {
    await noterConnexion({ apporteurId, evenement, versionLien, ...entetes });
  } catch {
    /* jamais bloquant */
  }
}

export async function noterConnexionDeLaRequete(
  apporteurId: string,
  evenement: EvenementConnexion,
  versionLien: number | null,
): Promise<void> {
  await noterAvecEntetes(apporteurId, evenement, versionLien, await lireEntetesDeLaRequete());
}
