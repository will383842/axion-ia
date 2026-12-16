// Textes de la page « Rejoindre l'équipe » (maquette v8 validée). Le même texte alimente la FAQ
// visible et le JSON-LD FAQPage. Aucun montant, aucun pourcentage, aucun fait inventé.
export const PHRASE_REGIONS =
  "Plusieurs collaborateurs par région, sans exclusivité. Aucun frais d’entrée.";

export const TITRE_PAGE = "Devenir apporteur d’affaires chez Axion-IA.com";
export const DESCRIPTION_PAGE =
  "Devenez apporteur d’affaires chez Axion-IA.com : voyez qui est déjà dans votre région. Plusieurs collaborateurs par région, sans exclusivité. Aucun frais d’entrée.";

export const RESERVATION_REJOINDRE = "/appel/apporteur?depuis=rejoindre";

export const ETAPES = [
  "Vous présentez",
  "Nous établissons la proposition",
  "Nous réalisons la mission",
] as const;

export const LIBERTE = [
  { titre: "Liberté", texte: "Votre rythme, votre région." },
  {
    titre: "Statut indépendant",
    texte: "Vous exercez sous votre propre statut professionnel d’indépendant.",
  },
  { titre: "Une équipe derrière vous", texte: "Nous chiffrons et réalisons." },
] as const;

export interface QuestionRejoindre {
  question: string;
  reponse: string;
}

export const FAQ_REJOINDRE: readonly QuestionRejoindre[] = [
  {
    question: "Qu’est-ce qu’un apporteur d’affaires ?",
    reponse:
      "Vous êtes collaborateur d’Axion-IA.com. Vous mettez en relation des dirigeants et Axion-IA.com, qui réalise ensuite la mission.",
  },
  { question: "Y a-t-il des frais d’entrée ?", reponse: "Non. Aucun frais d’entrée." },
  {
    question: "Peut-on être plusieurs dans une région ?",
    reponse: "Oui. Plusieurs collaborateurs par région, sans exclusivité.",
  },
  {
    question: "Quel est mon statut ?",
    reponse: "Vous exercez sous votre propre statut professionnel d’indépendant.",
  },
];
