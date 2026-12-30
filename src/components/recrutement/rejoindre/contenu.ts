// Textes de la page « Rejoindre l'équipe ». Le même texte alimente la FAQ visible et le JSON-LD
// FAQPage. Aucun montant tapé ici : la commission vient de `pricing.ts` par `contenu-2027.ts`
// (lecture seule), toujours « à titre indicatif », avec une phrase de repli si elle est masquée.
// Primes : ni montant ni seuil. Aucun fait inventé, aucune promesse de revenu.
import type { NomPictoTrait } from "@/components/pages-2027/socle/PictoTrait";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import {
  COMMENCER,
  COMMISSION,
  COMMISSION_VISIBLE,
  COMMISSIONS,
  ESPACE,
  FAQ,
  PAGE_WEB,
  PRIMES,
  QUESTION_COMBIEN,
  QUESTION_RECHERCHE,
  REPONSE_COMBIEN_SANS_TAUX,
} from "@/app/[locale]/devenir-commercial-ia/_v2027/contenu-2027";

export const PHRASE_REGIONS =
  "Plusieurs collaborateurs par région, sans exclusivité. Aucun frais d’entrée.";

export const TITRE_PAGE = "Devenir apporteur d’affaires IA · Axion-IA.com";
export const DESCRIPTION_PAGE =
  "Devenez apporteur d’affaires indépendant pour Axion-IA.com : une commission sur chaque Journée IA payée, sans exclusivité ni frais d’entrée. Postulez.";

/** Date de la dernière mise à jour des textes de cette page : affichée, et `dateModified` du JSON-LD. */
export const DATE_MAJ = { iso: "2026-12-28", lisible: "28 décembre 2026" } as const;

export const RESERVATION_REJOINDRE = "/appel/apporteur?depuis=rejoindre";

interface PhrasePicto {
  picto: NomPictoTrait;
  texte: string;
}

/** Bloc « En bref » : quatre phrases qui se lisent seules (moteurs de recherche et IA). */
export const EN_BREF: readonly PhrasePicto[] = [
  {
    picto: "porteVoix",
    texte:
      "Un apporteur d’affaires Axion-IA.com présente la Journée IA à des dirigeants d’entreprises, TPE ou PME.",
  },
  {
    picto: "equipe",
    texte: "Axion-IA.com mène ensuite le rendez-vous, établit le devis et réalise la journée.",
  },
  {
    picto: "courbe",
    texte: COMMISSION_VISIBLE
      ? `L’apporteur touche ${COMMISSION} HT, à titre indicatif, sur chaque Journée IA payée par l’entreprise.`
      : "L’apporteur touche une commission sur chaque Journée IA payée, détaillée dans son contrat.",
  },
  {
    picto: "coche",
    texte:
      "Il exerce comme indépendant, avec un numéro SIREN actif, sans exclusivité et sans frais d’entrée.",
  },
];

interface Carte {
  titre: string;
  picto: NomPictoTrait;
  texte: string;
}

export const PROFILS: readonly Carte[] = [
  {
    titre: "Ancien commercial",
    picto: "porteVoix",
    texte: "Vous avez gardé le contact avec des dirigeants et vous aimez présenter.",
  },
  {
    titre: "Expert-comptable ou conseil",
    picto: "courbe",
    texte:
      "Vos clients vous parlent d’IA : vous leur présentez la Journée IA, dans les règles de votre profession.",
  },
  {
    titre: "Consultant indépendant",
    picto: "boussole",
    texte: "La Journée IA complète vos missions, sans changer votre métier.",
  },
  {
    titre: "Agent ou courtier",
    picto: "calendrier",
    texte: "Vous rencontrez déjà des chefs d’entreprise dans votre activité.",
  },
  {
    titre: "Dirigeant avec un réseau",
    picto: "equipe",
    texte: "Vous connaissez d’autres dirigeants, dans votre ville ou parmi vos fournisseurs.",
  },
  {
    titre: "Retraité actif ou en reconversion",
    picto: "boucle",
    texte: "Vous avez un carnet d’adresses et l’envie de le faire vivre à votre rythme.",
  },
];

const enTexte = (t: TexteAccent): string =>
  typeof t === "string" ? t : `${t.avant}${t.accent}${t.apres ?? ""}`;

export const RECEVEZ: readonly Carte[] = [
  { titre: enTexte(PAGE_WEB.titre), picto: "oeil", texte: PAGE_WEB.long },
  { titre: enTexte(ESPACE.titre), picto: "livre", texte: ESPACE.long },
  { titre: enTexte(PRIMES.titre), picto: "etincelle", texte: PRIMES.long },
];

export const LIBERTE = [
  {
    titre: "Liberté",
    texte: "Vous avancez à votre rythme, dans votre région. Vous gardez votre activité.",
  },
  {
    titre: "Statut indépendant",
    texte: `Vous exercez sous votre propre statut professionnel. ${COMMENCER.statut}`,
  },
  {
    titre: "Votre commission",
    texte: `La commission est versée par virement, selon votre contrat. ${COMMISSIONS.regle}`,
  },
  {
    titre: "Une équipe derrière vous",
    texte:
      "Nous rencontrons l’entreprise, nous chiffrons et nous réalisons. Vous suivez vos entreprises dans l’espace apporteur.",
  },
] as const;

export interface QuestionRejoindre {
  question: string;
  reponse: string;
}

/** Déjà traitée par « Y a-t-il des frais d’entrée ? » et « Peut-on être plusieurs dans une région ? ». */
const DOUBLON = "Y a-t-il des frais, un quota, une exclusivité ?";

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
  ...FAQ.filter((f) => f.q !== DOUBLON && f.q !== QUESTION_RECHERCHE).map((f) => ({
    question: f.q,
    reponse: f.q === QUESTION_COMBIEN ? REPONSE_COMBIEN_SANS_TAUX : f.r,
  })),
];
