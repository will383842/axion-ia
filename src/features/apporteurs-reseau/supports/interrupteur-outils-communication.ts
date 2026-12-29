/**
 * Réseau d'apporteurs — l'interrupteur du « un seul moteur » (lot 11-A1).
 * Allumé, dans le NOUVEL espace : « Mes outils » est dessiné par le moteur du kit réseaux (couleurs de la
 * charte, textes du guide) et les couleurs des images du kit se choisissent.
 *
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_OUTILS_COMMUNICATION_ENABLED` vaut exactement "true".
 * Lu à CHAQUE appel. Côté SERVEUR seulement. Coolify pilote l'allumage ; le code ne le pose jamais.
 * Les bannières viennent du kit : sans `APPORTEUR_KIT_RESEAUX_ENABLED`, l'écran d'aujourd'hui reste.
 */
import { kitReseauxActif } from "./interrupteur-kit-reseaux";

export function outilsUnifiesActifs(): boolean {
  return process.env.APPORTEUR_OUTILS_COMMUNICATION_ENABLED === "true" && kitReseauxActif();
}
