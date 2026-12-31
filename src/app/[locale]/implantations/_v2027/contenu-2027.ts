/**
 * Textes des pages Implantations v2027 (hub, région, ville). Source : maquettes `37-implantations` et FICHE-SEO.
 * Le prix, le seuil, le délai et la règle de remboursement ne sont JAMAIS écrits ici : ils viennent de
 * `journee-ia-commun` (jetons). Aucun prix sur une page d'une région d'outre-mer (décision du 17/12/2026) : la
 * formule « sur demande » de `journee-ia-locale` la remplace. Aucune FAQ n'est inventée pour une ville ou une région :
 * `journee-ia-locale` fournit les textes déjà testés (longueurs, unicité, mots interdits).
 */

import { DATE_MAJ_IMPLANTATIONS } from "@/content/villes/journee-ia-locale";

export const CHEMIN_IMPLANTATIONS = "/implantations";

/** Nombre de villes principales sur le hub (hors Grenoble : jamais citée dans le maillage). */
export const NB_VILLES_HUB = 24;
/** Nombre de villes principales mises en avant sur une page région. */
export const NB_VILLES_REGION = 12;

export const HUB = {
  h1: "La Journée IA partout en France, dans vos locaux",
  appuiAccroche: "Moins de ressaisies et d’oublis : la même équipe produit plus, vous pilotez.",
  appui: "Un spécialiste de l’équipe Axion-IA.com vient dans votre entreprise, partout en France.",
  entree: "Entreprises · associations · collectivités",
  h2Journee: "Une journée dans vos locaux",
  h2Region: "Votre région",
  appuiRegion: "Chaque page région liste ses villes et ses communes.",
  h2Ville: "Votre ville",
  communeAbsente: "Votre commune n’est pas listée ? Elle l’est sur la page de sa région :",
  lienRegions: "voir les régions",
  h2Faq: "Questions sur la Journée IA dans votre entreprise",
  enBref:
    "La Journée IA se tient dans vos locaux, partout en France. Un spécialiste de l’équipe vient dans votre entreprise, à la date fixée avec vous.",
  appelTitre: "Votre région, votre date : parlons-en ?",
  /** Meta description et description de la WebPage : sans délai de remise du rapport (le prix est un jeton). */
  descriptionMeta:
    "La Journée IA se tient dans vos locaux, partout en France : audit le matin, vos équipes formées l’après-midi, rapport chiffré ensuite. {{PRIX}}.",
  mentionsLegales: "Axion-IA.com · siège social à Grenoble (38) · interventions partout en France.",
} as const;

/** Ordre des treize régions sur le hub (maquette 37). */
export const ORDRE_REGIONS_HUB = [
  "ile-de-france",
  "hauts-de-france",
  "normandie",
  "bretagne",
  "pays-de-la-loire",
  "centre-val-de-loire",
  "grand-est",
  "bourgogne-franche-comte",
  "nouvelle-aquitaine",
  "auvergne-rhone-alpes",
  "occitanie",
  "provence-alpes-cote-d-azur",
  "corse",
] as const;

/** Villes du hub, dans l'ordre de la maquette (le siège parmi les autres, jamais en tête). */
export const VILLES_HUB = [
  "paris",
  "marseille",
  "lyon",
  "toulouse",
  "nice",
  "nantes",
  "montpellier",
  "strasbourg",
  "bordeaux",
  "lille",
  "rennes",
  "reims",
  "toulon",
  "saint-etienne",
  "le-havre",
  "dijon",
  "angers",
  "grenoble",
  "nimes",
  "clermont-ferrand",
  "le-mans",
  "aix-en-provence",
  "brest",
  "tours",
] as const;

export const MOMENTS = [
  { quand: "Le matin", titre: "L’audit de vos tâches, sur place" },
  { quand: "L’après-midi", titre: "Vos équipes formées, jusqu’à 15" },
  { quand: "Le soir", titre: "Le point avec le dirigeant" },
] as const;

/** Suite de la phrase : `CorpsHub` écrit déjà « Ensuite : » devant. */
export const ENSUITE = `un rapport chiffré, en heures et en euros.`;

export const FAQ_HUB: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "Où se tient la Journée IA ?",
    r: "Dans vos locaux, partout en France. Un spécialiste de l’équipe vient dans votre entreprise, à la date fixée avec vous.",
  },
  {
    q: "Faut-il une agence près de chez moi ?",
    r: "Non. Que votre entreprise soit à Paris, à Brest ou dans une petite commune, la journée se déroule de la même façon, sur place.",
  },
  {
    q: "Combien de personnes peuvent être formées ?",
    r: "La formation accueille jusqu’à 15 personnes l’après-midi, pour le même prix de journée. Chaque personne formée reçoit une attestation.",
  },
  {
    q: "Pour quelles organisations ?",
    r: "TPE, PME, associations, collectivités et administrations.",
  },
  {
    q: "Comment réserver ?",
    r: "Réservez un appel : un échange, en visio ou par téléphone, gratuit et sans engagement. La date de la journée est fixée avec vous ensuite.",
  },
];

/** Les quatre temps de la journée, pour la page ville (maquette Rennes). */
export const MOMENTS_VILLE = [
  {
    quand: "Le matin",
    titre: "L’audit de vos tâches",
    texte: "Nous regardons comment votre entreprise travaille vraiment.",
  },
  {
    quand: "L’après-midi",
    titre: "Vos équipes formées",
    texte: "Jusqu’à 15 personnes. Une attestation par personne.",
  },
  { quand: "Le soir", titre: "Le point avec le dirigeant", texte: "Vos priorités, classées." },
  {
    quand: "Ensuite",
    titre: "Le rapport chiffré",
    texte: `Vos gains en heures et en euros.`,
  },
] as const;

/** Exemples de tâches regardées le matin (région) : génériques, jamais présentés comme des cas clients. */
export const TACHES_EXEMPLES = [
  "Stocks et commandes",
  "Dossiers de subventions",
  "Contrats et conformité",
  "Veille réglementaire",
] as const;

export const DATE_MAJ_ISO = DATE_MAJ_IMPLANTATIONS;
