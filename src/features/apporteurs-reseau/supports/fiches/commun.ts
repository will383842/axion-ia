import type { BlocFiche } from "../types";

/** Le QR mène à la page de la personne si elle est en ligne, sinon à l'accueil (route `/c/<code>`). */
export const PHRASE_QR_EN_LIGNE =
  "Scannez le code : vous arrivez sur ma page web, d’où vous réservez.";
/** La phrase d'appel des fiches en version client (sans apporteur) : aucune personne, aucun code à scanner. */
export const PHRASE_CLIENT = "Réservez un appel gratuit sur axion-ia.com.";
export const PHRASE_QR_HORS_LIGNE = "Scannez le code pour réserver sur axion-ia.com.";

/** L'appel à l'action de TOUTES les fiches : un échange avec une personne de l’équipe, gratuit, sans engagement. */
export const APPEL_DIAGNOSTIC: Extract<BlocFiche, { type: "mise-en-avant" }> = {
  type: "mise-en-avant",
  grand: "Gratuit",
  sous: "gratuit",
  titre: "Première étape : un ",
  accent: "échange gratuit",
  texte: "Avec une personne de l’équipe, en visio ou au téléphone, sans engagement.",
};
