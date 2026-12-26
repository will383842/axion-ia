/**
 * Interrupteur du contrat 2.13 (avenant n° 4), ÉTEINT par défaut : valeur exacte « true » ET interrupteur 2.11 actif
 * (la 2.13 contient les règles de la 2.11 : mêmes gardes). Il ne dépend PAS de l'interrupteur 2.12, qui reste éteint.
 */
import { contrat2_11Actif } from "./interrupteur-contrat-2-11";

export function contrat2_13Actif(env: Record<string, string | undefined> = process.env): boolean {
  return env.APPORTEURS_CONTRAT_2_13 === "true" && contrat2_11Actif(env);
}
