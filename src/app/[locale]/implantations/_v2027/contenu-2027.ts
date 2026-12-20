/**
 * Textes des pages Implantations v2027 (hub, région, ville). Source : maquettes `37-implantations` et FICHE-SEO.
 * Le prix, le seuil, le délai et la règle de remboursement ne sont JAMAIS écrits ici : ils viennent de
 * `journee-ia-commun` (jetons). Aucun prix sur une page d'une région d'outre-mer (décision du 17/12/2026) : la
 * formule « sur demande » de `journee-ia-locale` la remplace. Aucune FAQ n'est inventée pour une ville ou une région :
 * `journee-ia-locale` fournit les textes déjà testés (longueurs, unicité, mots interdits).
 */
import { DELAI_RAPPORT_JOURS_OUVRES } from "@/content/journee-ia-commun";

export const CHEMIN_IMPLANTATIONS = "/implantations";

/** Nombre de villes principales sur le hub (hors Grenoble : jamais citée dans le maillage). */
export const NB_VILLES_HUB = 24;
/** Nombre de villes principales mises en avant sur une page région. */
export const NB_VILLES_REGION = 12;

export const HUB = {
  h1: "La Journée IA partout en France, dans vos locaux",
  appui: "Un spécialiste de l’équipe Axion-IA.com vient chez vous, partout en France.",
  entree: "Entreprises · associations · collectivités · administrations",
  h2Journee: "Une journée, chez vous",
  h2Region: "Votre région",
  appuiRegion: "Chaque page région liste ses villes et ses communes.",
  h2Ville: "Votre ville",
  communeAbsente: "Votre commune n’est pas listée ? Elle l’est sur la page de sa région :",
  lienRegions: "voir les régions",
  h2Faq: "Questions sur la Journée IA chez vous",
  enBref:
    "La Journée IA se tient dans vos locaux, partout en France. Un spécialiste de l’équipe vient dans votre entreprise, à la date fixée avec vous.",
  appelTitre: "Votre région, votre date : parlons-en ?",
} as const;

export const MOMENTS = [
  { quand: "Le matin", titre: "L’audit de vos tâches, chez vous" },
  { quand: "L’après-midi", titre: "Vos équipes formées, jusqu’à 15" },
  { quand: "Le soir", titre: "Le point avec le dirigeant" },
] as const;

export const ENSUITE = `Ensuite : un rapport chiffré, en heures et en euros, sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés.`;

export const FAQ_HUB: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "Où se tient la Journée IA ?",
    r: "Dans vos locaux, partout en France. Un spécialiste de l’équipe vient dans votre entreprise, à la date fixée avec vous.",
  },
  {
    q: "Faut-il une agence près de chez moi ?",
    r: "Non. Que votre entreprise soit à Paris, à Brest ou dans une petite commune, la journée se déroule de la même façon, chez vous.",
  },
  {
    q: "Combien de personnes peuvent être formées ?",
    r: "La formation accueille jusqu’à 15 personnes l’après-midi, pour le même prix de journée. Chaque personne formée reçoit une attestation.",
  },
  {
    q: "Pour quelles organisations ?",
    r: "Entreprises, associations, collectivités, administrations et organisations : TPE, PME, ETI et grands groupes.",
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
    texte: `Vos gains en heures et en euros, sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés.`,
  },
] as const;

/** Exemples de tâches regardées le matin (région) : génériques, jamais présentés comme des cas clients. */
export const TACHES_EXEMPLES = [
  "Stocks et commandes",
  "Dossiers de subventions",
  "Contrats et conformité",
  "Veille réglementaire",
] as const;

export const DATE_MAJ_ISO = "2026-12-17";
