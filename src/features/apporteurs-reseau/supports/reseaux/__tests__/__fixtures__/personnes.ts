import type { PersonneKit } from "../../types";

/** Deux personnes FICTIVES. Aucune donnée réelle, aucun visage. */
export const CAMILLE: PersonneKit = {
  slug: "camille-lyon",
  nom: "Camille",
  accord: "f",
  palette: "collaboratrice",
  lieu: "à Lyon",
  lieuCourt: "Lyon",
  intitule: "Conseillère en organisation",
  secteurs: ["santé", "BTP"],
  url: "https://axion-ia.com/fr/equipe/camille-lyon",
  urlCourte: "axion-ia.com/fr/equipe/camille-lyon",
  jetonPhoto: "0123456789abcdef0123456789abcdef",
};

export const JULIEN: PersonneKit = {
  slug: "julien-rhone",
  nom: "Julien",
  accord: "m",
  palette: "collaborateur",
  lieu: "dans le Rhône",
  lieuCourt: "Rhône",
  intitule: null,
  secteurs: [],
  url: "https://axion-ia.com/fr/equipe/julien-rhone",
  urlCourte: "axion-ia.com/fr/equipe/julien-rhone",
  jetonPhoto: "fedcba9876543210fedcba9876543210",
};

export const PERSONNES = [CAMILLE, JULIEN] as const;
