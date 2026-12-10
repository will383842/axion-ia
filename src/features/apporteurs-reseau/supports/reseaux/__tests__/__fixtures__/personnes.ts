import { pointDansContour } from "@/components/equipe/contours-departements";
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
  metier: 12,
  codeDep: "69",
  pointVille: pointDansContour("69", 45.764, 4.8357),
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
  // Ni ville ni « ans de métier » : variantes « sans métier », carte sans point de ville.
  metier: null,
  codeDep: "69",
  pointVille: null,
};

const SECTEURS_REF = ["BTP et second œuvre", "Artisanat", "TPE, PME, ETI, organisations"];

/** Les deux personnes des maquettes v4.1 (`maquettes-v4/generer.mjs`) : le rendu est comparé à leurs captures. */
export const CAMILLE_REF: PersonneKit = {
  slug: "camille-lyon",
  nom: "Camille",
  accord: "f",
  palette: "collaboratrice",
  lieu: "à Lyon",
  lieuCourt: "Lyon",
  intitule: null,
  secteurs: SECTEURS_REF,
  url: "https://axion-ia.com/fr/equipe/camille-lyon",
  urlCourte: "axion-ia.com/fr/equipe/camille-lyon",
  jetonPhoto: "0123456789abcdef0123456789abcdef",
  metier: 12,
  codeDep: "69",
  pointVille: pointDansContour("69", 45.764, 4.8357),
};

export const THOMAS_REF: PersonneKit = {
  slug: "thomas-nantes",
  nom: "Thomas",
  accord: "m",
  palette: "collaborateur",
  lieu: "à Nantes",
  lieuCourt: "Nantes",
  intitule: null,
  secteurs: SECTEURS_REF,
  url: "https://axion-ia.com/fr/equipe/thomas-nantes",
  urlCourte: "axion-ia.com/fr/equipe/thomas-nantes",
  jetonPhoto: "fedcba9876543210fedcba9876543210",
  metier: 9,
  codeDep: "44",
  pointVille: pointDansContour("44", 47.2184, -1.5536),
};

export const PERSONNES_REF = [CAMILLE_REF, THOMAS_REF] as const;

export const PERSONNES = [CAMILLE, JULIEN] as const;
