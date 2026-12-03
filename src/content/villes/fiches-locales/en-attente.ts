/**
 * Fiches locales rédigées et sourcées, MAIS non enregistrées dans `FICHES_LOCALES` : chacune, une fois
 * ajoutée, fait passer une autre fiche sous le seuil de 250 mots propres de la porte de qualité
 * (`qualite-indexation.ts`) ou ne le dépasse pas elle-même, parce que les phrases d'ouverture sur les
 * chiffres Urssaf, la formulation des repères régionaux et l'encart « zone desservie » reprennent des
 * suites de 6 mots déjà présentes ailleurs. Mesure du 2026-12-03 (ajout glouton, dans l'ordre alphabétique,
 * à partir des neuf fiches enregistrées) : voir docs/villes/INTEGRATION-20.md.
 *
 * Pour en enregistrer une : réécrire ses phrases partagées, la déplacer dans `index.ts`, puis ajouter son
 * slug à `villes-indexees.ts` seulement si `villePasseLaPorte` le confirme et qu'aucune autre fiche ne
 * passe sous le seuil. Tant qu'une fiche est ici, sa page ville reste en `noindex` et sans fiche locale.
 */
import type { FicheLocale } from "./types";
import { FICHE_CANNES } from "./cannes";
import { FICHE_CRETEIL } from "./creteil";
import { FICHE_MONTELIMAR } from "./montelimar";
import { FICHE_NANTERRE } from "./nanterre";
import { FICHE_POITIERS } from "./poitiers";
import { FICHE_ROUBAIX } from "./roubaix";
import { FICHE_RUEIL_MALMAISON } from "./rueil-malmaison";
import { FICHE_SAINT_CHAMOND } from "./saint-chamond";
import { FICHE_SAINT_MARCELLIN } from "./saint-marcellin";
import { FICHE_VERSAILLES } from "./versailles";
import { FICHE_VITRY_SUR_SEINE } from "./vitry-sur-seine";

export const FICHES_EN_ATTENTE: Readonly<Record<string, FicheLocale>> = {
  cannes: FICHE_CANNES,
  creteil: FICHE_CRETEIL,
  montelimar: FICHE_MONTELIMAR,
  nanterre: FICHE_NANTERRE,
  poitiers: FICHE_POITIERS,
  roubaix: FICHE_ROUBAIX,
  "rueil-malmaison": FICHE_RUEIL_MALMAISON,
  "saint-chamond": FICHE_SAINT_CHAMOND,
  "saint-marcellin": FICHE_SAINT_MARCELLIN,
  versailles: FICHE_VERSAILLES,
  "vitry-sur-seine": FICHE_VITRY_SUR_SEINE,
};
