import { LIBELLES_CARTE } from "../carte-visite-libelles";

/**
 * La mention contractuelle du pied du bloc contact (8 pt), IDENTIQUE sur toutes les fiches remises aux clients
 * et sur la carte : « Apporteur d'affaires indépendant » / « Apporteuse d'affaires indépendante », suivi de la
 * marque. L'accord vient de `accordDe` (fiche de la personne) ou du choix de l'onglet, jamais du prénom.
 */
export function mentionApporteur(accord: "f" | "m"): string {
  const statut = accord === "f" ? LIBELLES_CARTE.mentionF : LIBELLES_CARTE.mentionM;
  return `${statut} ${LIBELLES_CARTE.marque}`.replace(/'/g, "’");
}
