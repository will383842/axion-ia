/**
 * Contenu de « Podcast dirigeants » v2027 (maquette 39 `maquette-podcast.html`, FICHE-SEO § 3).
 * Texte public : passe la garde des valeurs interdites.
 * ⛔ Retiré par rapport à l'ancienne page : « gratuit, sans contrepartie » (devient « Aucun achat n’est demandé »),
 * « partout en France » (zone non fixée), champ code postal (la ville suffit).
 */
export const CHEMIN = "/podcast";
export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";

export const TITRE_META = "Podcast dirigeants : tournage chez vous · Axion-IA.com";
export const DESCRIPTION_META =
  "Axion-IA.com vient tourner un épisode de podcast avec vous, dans vos locaux. Vous repartez avec la vidéo et l’audio, libres d’usage. Aucun achat demandé.";
export const NOM_FIL = "Podcast dirigeants";

export const H1 = { avant: "Votre podcast, tourné ", accent: "chez vous" } as const;
export const APPUI = "Nous venons filmer un épisode avec vous.";

/** « En bref » citable : 40 mots au plus. */
export const EN_BREF =
  "Axion-IA.com vient tourner un épisode de podcast avec vous, dans vos locaux. Vous parlez de votre métier, de votre parcours et de votre entreprise. Vous repartez avec la vidéo et l’audio, libres d’usage. Aucun achat n’est demandé.";

export const COMPRIS: ReadonlyArray<string> = [
  "Tournage dans vos locaux",
  "Son, image et montage",
  "Vidéo et audio, libres d’usage",
];

export const TITRE_FORMULAIRE = "Demander un tournage";

export const TITRE_COMMENT = { avant: "Comment ça ", accent: "se passe" } as const;
export const PAS: ReadonlyArray<{
  titre: string;
  appui: string;
  icone: "stylo" | "calendrier" | "personnes";
}> = [
  { titre: "Vous demandez", appui: "Quelques informations et votre ville.", icone: "stylo" },
  {
    titre: "Nous fixons une date",
    appui: "Nous vous rappelons pour caler un créneau.",
    icone: "calendrier",
  },
  {
    titre: "Nous tournons chez vous",
    appui: "Avec le matériel, dans vos locaux.",
    icone: "personnes",
  },
];

export const TITRE_POURQUOI = { avant: "Pourquoi nous le ", accent: "faisons" } as const;
export const POURQUOI = "Donner la parole aux dirigeants qui font tourner l’économie réelle.";
export const POURQUOI_PLUS =
  "Vous repartez avec un contenu vidéo et audio que vous utilisez comme bon vous semble : site, réseaux sociaux, recrutement, relations commerciales. Aucun achat n’est demandé.";

export const TITRE_FAQ = { avant: "Vos ", accent: "questions" } as const;
export const FAQ_ID = "faq-podcast";
export const FAQ: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "Que comprend le tournage ?",
    r: "Le tournage dans vos locaux, avec le matériel, la prise de son et d’image, le montage de l’épisode, puis les fichiers vidéo et audio, libres d’usage.",
  },
  {
    q: "Qui est invité ?",
    r: "Les dirigeants d’entreprise : vous parlez de votre métier, de votre parcours et de votre entreprise.",
  },
  {
    q: "Que puis-je faire de l’épisode ?",
    r: "Ce que vous voulez : votre site, vos réseaux sociaux, le recrutement, vos relations commerciales. Les fichiers sont libres d’usage.",
  },
  {
    q: "Faut-il acheter quelque chose ?",
    r: "Non. Aucun achat n’est demandé pour le tournage d’un épisode.",
  },
  {
    q: "Dans quelles villes venez-vous ?",
    r: "Dans vos locaux : indiquez votre ville dans le formulaire, nous vous répondons.",
  },
];

export const NUIT = {
  titre: { avant: "Votre histoire mérite un ", accent: "micro" },
  appui: "Dites-nous où se trouve votre entreprise.",
  bouton: "Demander un tournage",
} as const;

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: NOM_FIL, href: CHEMIN },
] as const;
