/**
 * Réseau d'apporteurs — le nouveau dessin de la console (lot 6-H1 et suivants).
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_CONSOLE_DESSIN_ENABLED` vaut exactement "true"
 * ET si la console V10 est allumée (le dessin se pose sur sa barre de section). Lu à CHAQUE appel,
 * côté SERVEUR seulement. Éteint : la console V10 actuelle est servie, au pixel près.
 */
import { consoleV10Active } from "./interrupteur-console-v10";

export function consoleDessinActif(): boolean {
  return consoleV10Active() && process.env.APPORTEUR_CONSOLE_DESSIN_ENABLED === "true";
}
