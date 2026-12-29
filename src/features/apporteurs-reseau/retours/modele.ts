/** Listes fermées et libellés des retours (les mêmes valeurs que les CHECK de la base). */
export const TYPES_RETOUR = ["suggestion", "difficulte", "retour_client"] as const;
export const STATUTS_RETOUR = [
  "nouveau",
  "en_cours",
  "attente_apporteur",
  "resolu",
  "clos",
] as const;
export const PRIORITES_RETOUR = ["normale", "haute"] as const;

export type TypeRetour = (typeof TYPES_RETOUR)[number];
export type StatutRetour = (typeof STATUTS_RETOUR)[number];
export type PrioriteRetour = (typeof PRIORITES_RETOUR)[number];

export const LIBELLE_TYPE: Record<TypeRetour, string> = {
  suggestion: "Suggestion",
  difficulte: "Difficulté",
  retour_client: "Retour client",
};
export const LIBELLE_STATUT: Record<StatutRetour, string> = {
  nouveau: "Nouveau",
  en_cours: "En cours",
  attente_apporteur: "En attente de l'apporteur",
  resolu: "Réglé",
  clos: "Clos",
};
export const LIBELLE_PRIORITE: Record<PrioriteRetour, string> = {
  normale: "Normale",
  haute: "Haute",
};

export const STATUTS_FINIS: ReadonlyArray<StatutRetour> = ["resolu", "clos"];

export const SUJET_MAX = 120;
export const TEXTE_MAX = 4000;
/** Ce que devient le sujet d'un retour après un effacement demandé par la personne. */
export const SUJET_EFFACE = "Retour effacé à la demande de la personne";
