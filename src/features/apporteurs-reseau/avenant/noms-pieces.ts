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
/** Avenant n° 2 : noms DISTINCTS de ceux du n° 1 (jamais une pièce du n° 1 remplacée par celle du n° 2). */
export const NOM_AVENANT_2_JOINT = "Avenant-2-contrat-apporteur-Axion-IA.pdf";
export const NOM_PREUVE_2_JOINTE = "Preuve-acceptation-avenant-2-Axion-IA.pdf";

/** Les trois noms de pièces d'une ligne, par version cible (« 2.11 » : avenant n° 2 ; toute autre : n° 1). */
export function nomsDesPieces(versionCible: string): {
  avenant: string;
  contrat: string;
  preuve: string;
} {
  return versionCible === "2.11"
    ? { avenant: NOM_AVENANT_2_JOINT, contrat: NOM_CONTRAT_2_11_JOINT, preuve: NOM_PREUVE_2_JOINTE }
    : { avenant: NOM_AVENANT_JOINT, contrat: NOM_CONTRAT_2_8_JOINT, preuve: NOM_PREUVE_JOINTE };
}

/** Valeur de `?quel=` de la route `avenant/pdf`, par nom de pièce. */
export const PIECE_AVENANT_PAR_NOM: Readonly<Record<string, PieceAvenant>> = {
  [NOM_AVENANT_JOINT]: "avenant",
  [NOM_CONTRAT_2_8_JOINT]: "contrat",
  [NOM_PREUVE_JOINTE]: "preuve",
  [NOM_AVENANT_2_JOINT]: "avenant",
  [NOM_CONTRAT_2_11_JOINT]: "contrat",
  [NOM_PREUVE_2_JOINTE]: "preuve",
};

export type PieceAvenant = "avenant" | "contrat" | "preuve";

/**
 * Clé déterministe du PDF du contrat accepté (l'empreinte est dans le nom). Avenant n° 2 : `contrat-2.11-…`, jamais
 * la clé du contrat 2.8 du n° 1 (aucune pièce du n° 1 écrasée). Sans version, ou toute autre : la clé 2.8 d'avant.
 */
export function cleContratAvenant(
  apporteurId: string,
  texteContratSha256: string,
  versionCible?: string,
): string {
  const v = versionCible === "2.11" ? "2.11" : "2.8";
  return `apporteurs/${apporteurId}/contrat-${v}-${texteContratSha256.slice(0, 16)}.pdf`;
}
