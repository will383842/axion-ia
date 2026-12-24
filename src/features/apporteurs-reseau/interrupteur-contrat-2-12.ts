/**
 * Interrupteur du contrat 2.12, ÉTEINT par défaut : valeur exacte « true » ET interrupteur 2.11 actif (la 2.12 est
 * la 2.11 à un paragraphe près : mêmes gardes).
 */
import { contrat2_11Actif } from "./interrupteur-contrat-2-11";

export function contrat2_12Actif(env: Record<string, string | undefined> = process.env): boolean {
  return env.APPORTEURS_CONTRAT_2_12 === "true" && contrat2_11Actif(env);
}
