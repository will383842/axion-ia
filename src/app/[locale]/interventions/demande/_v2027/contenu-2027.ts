/**
 * Textes de /fr/interventions/demande v2027 (demande de formation ou de coaching).
 * Source : maquette `51-pages-isolees-2/maquette-interventions-demande.html` (19/12/2026).
 * Le formulaire est celui de l'ancienne page (composant partagé, ses champs, son antispam et son envoi ne changent pas).
 */
export const DATE_MAJ_DEMANDE_ISO = "2026-12-19";
export const DATE_MAJ_DEMANDE_LISIBLE = "19 décembre 2026";

export const DEMANDE = {
  chemin: "/interventions/demande",
  titreMeta: "Demander une formation IA pour vos équipes · Axion-IA.com",
  description:
    "Décrivez votre besoin de formation IA : équipe, taille, contexte. Un collaborateur d’Axion-IA.com vous répond avec une proposition personnalisée.",
  chip: "Formation · Coaching",
  h1: { avant: "Votre besoin, ", accent: "en quelques mots" },
  h1Texte: "Votre besoin, en quelques mots",
  appui: "Un collaborateur d’Axion-IA.com vous répond.",
  enBref:
    "Ce formulaire sert à demander une formation IA ou un coaching pour vos équipes ou pour vous. Vous décrivez le besoin, la taille de l’équipe, votre secteur et les dates envisagées. Un collaborateur d’Axion-IA.com lit votre demande et vous répond avec une proposition adaptée, sans engagement.",
  temps: [
    { icone: "crayon", libelle: "Vous décrivez" },
    { icone: "equipe", libelle: "Nous lisons" },
    { icone: "courrier", libelle: "Nous répondons" },
  ],
  titreAlternatives: { avant: "Vous préférez en ", accent: "parler", apres: "\u00a0?" },
  alternatives: [
    {
      href: "/fr/appel",
      icone: "courrier",
      titre: "Réserver un appel",
      texte: "Un échange, en visio ou par téléphone, gratuit et sans engagement",
    },
    {
      href: "/fr/formations",
      icone: "equipe",
      titre: "Les formations",
      texte: "Par métier et par secteur",
    },
    {
      href: "/fr/un-a-un",
      icone: "recherche",
      titre: "Le Coaching IA",
      texte: "Une journée à deux",
    },
    {
      href: "/fr/contact",
      icone: "crayon",
      titre: "Nous écrire",
      texte: "Une question avant de décrire",
    },
  ],
  titreFaq: { avant: "Avant de ", accent: "demander" },
  faq: [
    {
      q: "Que se passe-t-il après l’envoi ?",
      r: "Un collaborateur d’Axion-IA.com lit votre demande et vous répond avec une proposition adaptée. Chaque demande est traitée une par une.",
    },
    {
      q: "Dois-je savoir quelle intervention choisir ?",
      r: "Non. Décrivez votre besoin avec vos mots : l’équipe vous oriente vers la bonne intervention.",
    },
    {
      q: "Que deviennent mes informations ?",
      r: "Elles ne servent qu’à traiter votre demande : aucune revente, aucun profilage publicitaire. Vous pouvez demander leur suppression à tout moment.",
    },
  ],
} as const;
