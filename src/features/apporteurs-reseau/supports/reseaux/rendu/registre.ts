import { GABARITS_FACEBOOK } from "../gabarits/facebook";
import { GABARITS_GOOGLE_BUSINESS } from "../gabarits/google-business";
import { GABARITS_RESEAU_PRO } from "../gabarits/linkedin";
import { GABARITS_PORTRAIT_34 } from "../gabarits/portrait-34";
import { GABARITS_VERTICAL_916 } from "../gabarits/vertical-916";
import type { RegistreGabarits } from "./contexte";
import { GABARITS_PHOTO_PROFIL } from "./photo-profil";

/**
 * Registre des gabarits : chaque développeur remplit SON fichier (un `RegistreGabarits` exporté), jamais celui-ci.
 * Une clé absente = gabarit pas encore écrit : `rendreVisuelKit` rend `null` (la route répond 404).
 */
export const GABARITS: RegistreGabarits = {
  ...GABARITS_PHOTO_PROFIL,
  ...GABARITS_FACEBOOK,
  ...GABARITS_RESEAU_PRO,
  ...GABARITS_PORTRAIT_34,
  ...GABARITS_VERTICAL_916,
  ...GABARITS_GOOGLE_BUSINESS,
};
