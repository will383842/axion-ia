/**
 * Fiches locales rédigées et sourcées, MAIS non enregistrées dans `FICHES_LOCALES`, donc pages ville en
 * `noindex` et sans fiche locale (mesure du 2026-12-03) :
 * - Saint-Marcellin : `institutions` est vide ; aucune source vérifiable sur la liste blanche de domaines
 *   n'a été trouvée pour trois institutions publiques ;
 * - Rueil-Malmaison : deux de ses institutions (Rueil-sur-Seine, écoquartier de l'Arsenal) ne s'appuient
 *   que sur des sources secondaires (lesepl.fr, construction21.org), hors liste blanche.
 * Pour en enregistrer une : remplacer ces sources par des sites officiels, la déplacer dans `index.ts`,
 * puis ajouter son slug à `villes-indexees.ts`.
 */
import type { FicheLocale } from "./types";
import { FICHE_RUEIL_MALMAISON } from "./rueil-malmaison";
import { FICHE_SAINT_MARCELLIN } from "./saint-marcellin";

export const FICHES_EN_ATTENTE: Readonly<Record<string, FicheLocale>> = {
  "rueil-malmaison": FICHE_RUEIL_MALMAISON,
  "saint-marcellin": FICHE_SAINT_MARCELLIN,
};
