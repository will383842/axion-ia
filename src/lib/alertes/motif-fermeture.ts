/**
 * Pourquoi une alerte s'est fermée (module pur). Le motif vit dans `metadata.motifResolution` :
 * aucune colonne n'existe, et aucune migration n'est nécessaire.
 */

export const CLE_MOTIF = "motifResolution";

export const MOTIF_A_LA_MAIN = "Fermée à la main.";
export const MOTIF_CONDITION_DISPARUE =
  "Fermée automatiquement : la condition qui la déclenchait a disparu.";
export const MOTIF_REGROUPEE =
  "Fermée automatiquement : regroupée dans une seule alerte sur le même sujet, ou point traité.";
export const MOTIF_PLUS_CONSTATE =
  "Fermée automatiquement : le problème signalé n'est plus constaté.";
export const MOTIF_ESSAI = "Fermée automatiquement : elle visait un essai.";
export const MOTIF_CONTRAT_PARTI =
  "Fermée automatiquement : la demande a eu sa suite (contrat envoyé, signé, ou dossier clos).";
export const MOTIF_BLOCAGE_LEVE =
  "Fermée : le blocage de l'adresse a été levé depuis « E-mails envoyés ».";

/** Codes passés d'une alerte par élément à une seule alerte. */
export const CODES_REGROUPES: readonly string[] = ["offres_site_non_verifiees"];

export function enObjet(metadata: unknown): Record<string, unknown> {
  return typeof metadata === "object" && metadata !== null && !Array.isArray(metadata)
    ? (metadata as Record<string, unknown>)
    : {};
}

/** Le motif enregistré ; sinon on dit qu'il manque, sans en inventer un. */
export function motifFermeture(alerte: {
  readonly metadata: unknown;
  readonly message?: string;
}): string {
  const motif = enObjet(alerte.metadata)[CLE_MOTIF];
  if (typeof motif === "string" && motif !== "") return motif;
  // Mention datée posée par la sonde des e-mails (`refermerAlertesRetablies`).
  return alerte.message?.includes("Rétabli le")
    ? "Le problème signalé n'est plus constaté (date à la fin du texte)."
    : "Motif non enregistré (fermée à la main, ou avant l'enregistrement des motifs).";
}
