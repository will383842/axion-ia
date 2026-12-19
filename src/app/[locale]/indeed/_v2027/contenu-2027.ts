/**
 * Landings d'annonce v2027 (`/fr/indeed`, `/fr/leboncoin`), textes (maquettes `39-isolees-erreurs-landings`, 19/12/2026).
 * Une offre, deux canaux : seul le badge d'entrée et l'accroche changent. Aucun montant tapé : la rémunération se dit
 * toujours « sur chaque Journée IA payée », le détail est dans le contrat. Vocabulaire : « Axion-IA.com » (jamais seul).
 * Les adresses et la mesure (`?depuis=`) sont celles de l'ancienne page.
 */
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import type { PartenaireSource } from "@/content/recrutement/partenaire-landings";

export const CLE_PAGE = "landing-annonce" as const;
export const LIBELLE_BOUTON = "Compléter mon dossier";
export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";

export interface CanalAnnonce {
  badge: string;
  titreMeta: string;
  descriptionMeta: string;
  h1: TexteAccent;
  /** Version téléphone (courte) et ordinateur (complète) de la phrase sous le titre. */
  courte: string;
  longue: string;
  micro: string;
  etapes: ReadonlyArray<{ titre: string; court: string; long: string }>;
  faq: ReadonlyArray<{ q: string; r: string }>;
}

export const CANAUX: Readonly<Record<PartenaireSource, CanalAnnonce>> = {
  indeed: {
    badge: "Vu sur Indeed · sans CV",
    titreMeta: "Apporteur d’affaires IA indépendant, sans CV · Axion-IA.com",
    descriptionMeta:
      "Présentez la Journée IA à des dirigeants que vous connaissez ; Axion-IA.com fait le reste. Sans CV, sans frais d’entrée, sans exclusivité.",
    h1: { avant: "Présentez la Journée IA à vos ", accent: "contacts" },
    courte: "Nous faisons le reste. Sans frais d’entrée.",
    longue:
      "Vous présentez la Journée IA à des dirigeants que vous connaissez ; l’équipe d’Axion-IA.com fait le reste. Sans frais d’entrée.",
    micro: "Sans exclusivité",
    etapes: [
      {
        titre: "Un dossier court",
        court: "En ligne, sans CV.",
        long: "Le dossier se remplit en ligne, sans CV.",
      },
      {
        titre: "Une personne le lit",
        court: "Quelqu’un de l’équipe.",
        long: "Une personne de l’équipe le lit et vous répond.",
      },
      {
        titre: "Un échange",
        court: "Pour se connaître.",
        long: "Nous échangeons ensemble pour voir si cela vous convient.",
      },
    ],
    faq: [
      {
        q: "Faut-il un CV ?",
        r: "Non. Le dossier est court et se remplit en ligne ; une personne de l’équipe le lit.",
      },
      {
        q: "Que présentez-vous ?",
        r: "La Journée IA, à des dirigeants que vous connaissez : un audit le matin, une formation l’après-midi, dans leurs locaux.",
      },
      {
        q: "Comment suis-je rémunéré ?",
        r: "À la commission, sur chaque Journée IA payée. Le détail figure dans votre contrat. Il n’y a ni frais d’entrée ni exclusivité.",
      },
    ],
  },
  leboncoin: {
    badge: "Vu sur Le Bon Coin",
    titreMeta: "Présentez la Journée IA à des dirigeants · Axion-IA.com",
    descriptionMeta:
      "Vous connaissez des dirigeants ? Présentez-leur la Journée IA ; Axion-IA.com fait le reste. Sans CV, sans frais d’entrée, sans exclusivité.",
    h1: { avant: "Vous connaissez des ", accent: "dirigeants", apres: " ?" },
    courte: "Présentez-leur la Journée IA. Nous faisons le reste.",
    longue:
      "Présentez-leur la Journée IA. L’équipe d’Axion-IA.com prend le relais, de la première rencontre jusqu’à la journée chez eux.",
    micro: "Sans CV · sans exclusivité",
    etapes: [
      {
        titre: "Vous présentez",
        court: "Un dirigeant que vous connaissez.",
        long: "Vous présentez la Journée IA à un dirigeant que vous connaissez.",
      },
      {
        titre: "Nous prenons le relais",
        court: "Nous faisons le reste.",
        long: "L’équipe d’Axion-IA.com rencontre l’entreprise et organise la journée.",
      },
      {
        titre: "Commission à la clé",
        court: "Sur chaque Journée IA payée.",
        long: "Une commission sur chaque Journée IA payée, détaillée dans votre contrat.",
      },
    ],
    faq: [
      {
        q: "Qui est derrière cette annonce ?",
        r: "Axion-IA.com, qui aide les entreprises à mettre l’IA au travail. Vous présentez la Journée IA à des dirigeants que vous connaissez ; nous faisons le reste.",
      },
      {
        q: "Comment suis-je rémunéré ?",
        r: "À la commission, sur chaque Journée IA payée. Le détail figure dans votre contrat, sans frais d’entrée ni exclusivité.",
      },
      {
        q: "Que dois-je préparer ?",
        r: "Rien de plus que le dossier en ligne, sans CV : une personne de l’équipe le lit et vous répond.",
      },
    ],
  },
};

export const TITRE_ETAPES: TexteAccent = { avant: "Les trois ", accent: "temps" };
export const TITRE_FAQ: TexteAccent = { avant: "Vos ", accent: "questions" };
export const APPEL_FINAL: TexteAccent = { avant: "Prêt à ", accent: "commencer" };
