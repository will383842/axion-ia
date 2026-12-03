/**
 * Fiches locales rédigées et sourcées, MAIS non enregistrées dans `FICHES_LOCALES`, donc pages ville en
 * `noindex` et sans fiche locale (mesure du 2026-12-03) :
 * - Saint-Marcellin : `institutions` est vide ; aucune source vérifiable sur la liste blanche de domaines
 *   n'a été trouvée pour trois institutions publiques ;
 * - Rueil-Malmaison : deux de ses institutions (Rueil-sur-Seine, écoquartier de l'Arsenal) ne s'appuient
 *   que sur des sources secondaires (lesepl.fr, construction21.org), hors liste blanche.
 * - Créteil, Nanterre, Roubaix, Versailles, Vitry-sur-Seine : une fois les faits locaux sans source retirés
 *   (relecture de la PR 2818), chacune reste sous les 250 mots propres de la porte de qualité
 *   (`qualite-indexation.ts`) ; compléter par des faits sourcés (URL et date), jamais par du remplissage.
 * Pour en enregistrer une : remplacer ces sources par des sites officiels, la déplacer dans `index.ts`,
 * puis ajouter son slug à `villes-indexees.ts`.
 */
import type { FicheLocale } from "./types";
import { FICHE_CRETEIL } from "./creteil";
import { FICHE_NANTERRE } from "./nanterre";
import { FICHE_ROUBAIX } from "./roubaix";
import { FICHE_VERSAILLES } from "./versailles";
import { FICHE_VITRY_SUR_SEINE } from "./vitry-sur-seine";
import { FICHE_RUEIL_MALMAISON } from "./rueil-malmaison";
import { FICHE_SAINT_MARCELLIN } from "./saint-marcellin";

export const FICHES_EN_ATTENTE: Readonly<Record<string, FicheLocale>> = {
  creteil: FICHE_CRETEIL,
  nanterre: FICHE_NANTERRE,
  roubaix: FICHE_ROUBAIX,
  versailles: FICHE_VERSAILLES,
  "vitry-sur-seine": FICHE_VITRY_SUR_SEINE,
  "rueil-malmaison": FICHE_RUEIL_MALMAISON,
  "saint-marcellin": FICHE_SAINT_MARCELLIN,
};
