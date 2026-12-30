/**
 * Forme du slug d'une formation (REFONTE-502). Module pur, lu par l'action de création
 * et par `FormationForm`. Les formations existantes ne sont ni relues ni réécrites.
 */

export const FORME_SLUG_FORMATION = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const LONGUEUR_MAX_SLUG_FORMATION = 180;

export const MESSAGE_SLUG_MAL_FORME =
  "Le slug n'accepte que des minuscules sans accent, des chiffres et des tirets simples (exemple : ia-express-2).";

export const MESSAGE_SLUG_PRIS =
  "Ce slug est déjà utilisé par une autre formation : choisissez-en un autre.";
