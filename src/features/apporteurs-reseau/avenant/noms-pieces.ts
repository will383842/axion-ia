/**
 * Noms des trois pièces jointes à l'e-mail « Votre acceptation est enregistrée ».
 *
 * Module PUR (aucun import serveur) : il est partagé par l'assemblage des pièces (`pieces.ts`) et
 * par l'historique des e-mails de la console (composant client), qui retrouve la pièce par son nom.
 */

export const NOM_AVENANT_JOINT = "Avenant-contrat-apporteur-Axion-IA.pdf";
export const NOM_CONTRAT_2_8_JOINT = "Contrat-apporteur-Axion-IA-version-2.8.pdf";
/** Avenant n° 2 (préparé, non activé) : le contrat 2.11 joint. */
export const NOM_CONTRAT_2_11_JOINT = "Contrat-apporteur-Axion-IA-version-2.11.pdf";
export const NOM_PREUVE_JOINTE = "Preuve-acceptation-avenant-Axion-IA.pdf";

/** Valeur de `?quel=` de la route `avenant/pdf`, par nom de pièce. */
export const PIECE_AVENANT_PAR_NOM: Readonly<Record<string, PieceAvenant>> = {
  [NOM_AVENANT_JOINT]: "avenant",
  [NOM_CONTRAT_2_8_JOINT]: "contrat",
  [NOM_PREUVE_JOINTE]: "preuve",
};

export type PieceAvenant = "avenant" | "contrat" | "preuve";
