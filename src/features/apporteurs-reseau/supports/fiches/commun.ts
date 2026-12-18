import { DUREE_RDV, DUREE_RDV_COURTE } from "@/content/offre";

import type { BlocFiche } from "../types";

/** Le QR mène à la page de la personne si elle est en ligne, sinon à l'accueil (route `/c/<code>`). */
export const PHRASE_QR_EN_LIGNE =
  "Scannez le code : vous arrivez sur ma page web, d’où vous réservez.";
/** La phrase d'appel des fiches en version client (sans apporteur) : aucune personne, aucun code à scanner. */
export const PHRASE_CLIENT = "Réservez votre Diagnostic IA gratuit sur axion-ia.com.";
export const PHRASE_QR_HORS_LIGNE = "Scannez le code pour réserver sur axion-ia.com.";

/** L'appel à l'action de TOUTES les fiches : le Diagnostic IA, gratuit, 45 minutes, sans engagement. */
export const APPEL_DIAGNOSTIC: Extract<BlocFiche, { type: "mise-en-avant" }> = {
  type: "mise-en-avant",
  grand: DUREE_RDV_COURTE,
  sous: "gratuit",
  titre: "Première étape : le ",
  accent: "Diagnostic IA, gratuit",
  texte: `${DUREE_RDV}, en visio ou par téléphone, sans engagement.`,
};
