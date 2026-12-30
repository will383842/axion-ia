/**
 * Tour France IA v2027, textes (maquette `39-isolees-erreurs-landings/maquette-landing-tour.html`, 19/12/2026).
 * ⚠️ Le Tour est ÉTEINT (`TOUR_PUBLIC = false`) : cette page sert de modèle pour une réouverture et ne change rien tant
 * que la clé `landing-tour` vaut « ancienne ». Mots retirés par le registre : « offerte », « 4 h », « heures perdues »,
 * durée de la visio, photo du fondateur, « de 2 à 250 salariés ». Aucun prix. « Axion-IA.com » (jamais seul).
 */
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

export const CLE_PAGE = "landing-tour" as const;
export const CHEMIN = "/tour-france-ia";
export const DATE_MAJ_ISO = "2026-12-22";
export const DATE_MAJ_LISIBLE = "22 décembre 2026";

export const TITRE_META = "Tour France IA : une journée dans votre ville · Axion-IA.com";
export const DESCRIPTION_META =
  "Une journée sur place : un audit de votre activité, puis la formation de votre équipe à l’IA. Cinq entreprises par ville, après une visio.";

export const SURTITRE = "Tour France IA";
/** Le nom du Tour reste en tête du H1 (lu par les moteurs et les lecteurs d'écran) ; à l'écran, c'est la pastille. */
export const H1_PREFIXE = "Tour France IA : ";
/** Ordre du 22/12 : le gain (la marge), puis la tâche (une journée chez vous) ; l'IA vient dans la phrase d'appui. */
export const H1 = {
  avant: "Une journée dans vos locaux pour repérer où gagner de la ",
  accent: "marge",
} as const;
export const HERO = {
  court: "Un audit, puis votre équipe formée à l’IA.",
  long: "Un audit de votre activité, puis votre équipe formée à l’IA, dans vos locaux.",
  enBref:
    "Le Tour France IA s’arrête dans votre ville : une journée sur place, un audit de votre activité puis la formation de votre équipe à l’IA, animée par un spécialiste de l’équipe Axion-IA.com. Dans chaque ville, le Tour s’arrête chez cinq entreprises, après une visio.",
  micro: "Un échange en visio, sans engagement",
  altCarte:
    "Carte de France : le trajet du Tour France IA, d’une ville à l’autre, et l’étape « votre ville »",
  billet: { etape: "Étape", ville: "Votre ville", places: "5 entreprises" },
};
export const LIBELLE_BOUTON = "Envoyer ma demande";

export const TITRE_ETAPES: TexteAccent = { avant: "Les trois ", accent: "temps" };
export const REPERES_ETAPES = ["Avant", "Le matin", "L’après-midi"] as const;
export const ETAPES = [
  {
    titre: "Une visio",
    court: "Pour faire connaissance.",
    long: "Nous faisons connaissance et regardons votre activité.",
  },
  {
    titre: "L’audit sur place",
    court: "Sur place.",
    long: "Un audit de votre activité, dans vos locaux.",
  },
  {
    titre: "Votre équipe formée",
    court: "À l’IA.",
    long: "La formation de votre équipe à l’IA, dans vos locaux.",
  },
] as const;

export const TITRE_CONDITIONS: TexteAccent = { avant: "Les ", accent: "conditions" };
export const CONDITIONS =
  "Pour les 5 entreprises retenues par ville, après une visio, en échange d’un podcast dans vos locaux. Votre ville s’ouvre dès 5 demandes.";
export const LIEN_CONDITIONS = "Conditions générales";
/** Les conditions, une idée par carte (mêmes faits que `CONDITIONS`, phrase gardée entière sous les cartes). */
export const CONDITIONS_CARTES = [
  { id: "places", gros: "5", titre: "entreprises par ville" },
  { id: "visio", gros: "1", titre: "visio avant d’être retenu" },
  { id: "podcast", gros: "1", titre: "podcast tourné dans vos locaux, en échange" },
] as const;
export const TITRE_EN_BREF = "En bref";

export const TITRE_FAQ: TexteAccent = { avant: "Vos ", accent: "questions" };
export const FAQ = [
  {
    q: "Qui est retenu ?",
    r: "Cinq entreprises par ville, après une visio. Votre ville s’ouvre dès 5 demandes.",
  },
  {
    q: "Que comprend la journée ?",
    r: "Un audit de votre activité, puis la formation de votre équipe à l’IA, sur place. Un spécialiste de l’équipe Axion-IA.com vient dans vos locaux.",
  },
  {
    q: "Quelle contrepartie ?",
    r: "La contrepartie, un podcast tourné dans vos locaux, est précisée dans les conditions générales du Tour.",
  },
] as const;

export const APPEL_FINAL: TexteAccent = {
  avant: "Votre ville ",
  accent: "s’ouvre",
  apres: " dès 5 demandes",
};
export const NON_AFFILIATION =
  "Le Tour France IA n’a aucun lien avec le Tour de France cycliste ni avec son organisateur.";
