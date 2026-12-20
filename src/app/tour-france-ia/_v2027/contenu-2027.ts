/**
 * Tour France IA v2027, textes (maquette `39-isolees-erreurs-landings/maquette-landing-tour.html`, 19/12/2026).
 * ⚠️ Le Tour est ÉTEINT (`TOUR_PUBLIC = false`) : cette page sert de modèle pour une réouverture et ne change rien tant
 * que la clé `landing-tour` vaut « ancienne ». Mots retirés par le registre : « offerte », « 4 h », « heures perdues »,
 * durée de la visio, photo du fondateur, « de 2 à 250 salariés ». Aucun prix. « Axion-IA.com » (jamais seul).
 */
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

export const CLE_PAGE = "landing-tour" as const;
export const CHEMIN = "/tour-france-ia";
export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";

export const TITRE_META = "Tour France IA : une journée dans votre ville · Axion-IA.com";
export const DESCRIPTION_META =
  "Une journée chez vous : un audit de votre activité, puis la formation de votre équipe à l’IA. Cinq entreprises par ville, après une visio.";

export const SURTITRE = "Tour France IA";
export const H1: TexteAccent = {
  avant: "Tour France IA : une journée chez vous pour savoir ",
  accent: "par où commencer",
  apres: " avec l’IA",
};
export const HERO = {
  court: "Audit, puis formation de votre équipe, chez vous.",
  long: "Repérez où votre entreprise gagne du temps et de la marge : audit, puis formation de votre équipe, chez vous.",
  enBref:
    "Le Tour France IA s’arrête dans votre ville : une journée chez vous, un audit de votre activité puis la formation de votre équipe à l’IA, animée par un spécialiste de l’équipe Axion-IA.com. Dans chaque ville, le Tour s’arrête chez cinq entreprises, après une visio.",
  micro: "Un échange en visio, sans engagement",
};
export const LIBELLE_BOUTON = "Envoyer ma demande";

export const TITRE_ETAPES: TexteAccent = { avant: "Les trois ", accent: "temps" };
export const ETAPES = [
  {
    titre: "Une visio",
    court: "Pour faire connaissance.",
    long: "Nous faisons connaissance et regardons votre activité.",
  },
  {
    titre: "L’audit chez vous",
    court: "Sur place.",
    long: "Un audit de votre activité, dans vos locaux.",
  },
  {
    titre: "Votre équipe formée",
    court: "À l’IA.",
    long: "La formation de votre équipe à l’IA, chez vous.",
  },
] as const;

export const TITRE_CONDITIONS: TexteAccent = { avant: "Les ", accent: "conditions" };
export const CONDITIONS =
  "Pour les 5 entreprises retenues par ville, après une visio, en échange d’un podcast chez vous. Votre ville s’ouvre dès 5 demandes.";
export const LIEN_CONDITIONS = "Conditions générales";

export const TITRE_FAQ: TexteAccent = { avant: "Vos ", accent: "questions" };
export const FAQ = [
  {
    q: "Qui est retenu ?",
    r: "Cinq entreprises par ville, après une visio. Votre ville s’ouvre dès 5 demandes.",
  },
  {
    q: "Que comprend la journée ?",
    r: "Un audit de votre activité, puis la formation de votre équipe à l’IA, chez vous. Un spécialiste de l’équipe Axion-IA.com vient dans vos locaux.",
  },
  {
    q: "Quelle contrepartie ?",
    r: "La contrepartie, un podcast tourné chez vous, est précisée dans les conditions générales du Tour.",
  },
] as const;

export const APPEL_FINAL: TexteAccent = {
  avant: "Votre ville ",
  accent: "s’ouvre",
  apres: " dès 5 demandes",
};
export const NON_AFFILIATION =
  "Le Tour France IA n’a aucun lien avec le Tour de France cycliste ni avec son organisateur.";
