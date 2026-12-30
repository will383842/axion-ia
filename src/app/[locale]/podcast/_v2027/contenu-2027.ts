/**
 * Contenu de « Podcast dirigeants » v2027 (maquette 39, FICHE-SEO § 3). Texte public : passe la garde des valeurs interdites.
 * « Aucun achat n'est demandé » remplace « gratuit, sans contrepartie » de l'ancienne page ; aucune zone n'est promise
 * (le code et le registre ne fixent pas la zone du podcast) : la ville se renseigne dans le formulaire.
 */
export const CHEMIN = "/podcast";
export const DATE_MAJ_ISO = "2026-12-22";
export const DATE_MAJ_LISIBLE = "22 décembre 2026";

export const TITRE_META = "Podcast dirigeants : tournage dans vos locaux · Axion-IA.com";
export const DESCRIPTION_META =
  "Axion-IA.com vient tourner un épisode de podcast avec vous, dans vos locaux. Vous repartez avec la vidéo et l’audio, libres d’usage. Aucun achat demandé.";
export const NOM_JSONLD = "Podcast dirigeants : tournage dans vos locaux";

export const H1 = { avant: "Votre podcast, tourné ", accent: "dans vos locaux" } as const;
export const APPUI = "Nous venons filmer un épisode avec vous.";
export const EN_BREF =
  "Axion-IA.com vient tourner un épisode de podcast avec vous, dans vos locaux. Vous parlez de votre métier, de votre parcours et de votre entreprise. Vous repartez avec la vidéo et l’audio, libres d’usage. Aucun achat n’est demandé.";
export const TITRE_FORMULAIRE = "Demander un tournage";
export const BOUTON_HERO = "Demander un tournage";
export const MICRO_HERO = "Aucun achat n’est demandé";
export const ALT_VISUEL =
  "Un bureau d’entreprise transformé en plateau : un micro, une caméra et le voyant d’enregistrement";
export const TITRE_EN_BREF = "En bref";
export const TITRE_COMPRIS = { avant: "Ce qui est ", accent: "compris" } as const;
/** Où sert l'épisode (mêmes usages que `POURQUOI_PLUS`, une tuile chacun). */
export const USAGES = [
  { id: "site", nom: "Votre site" },
  { id: "reseaux", nom: "Vos réseaux sociaux" },
  { id: "recrutement", nom: "Le recrutement" },
  { id: "commerce", nom: "Vos relations commerciales" },
] as const;
export const PISTE = "Piste";

export const COMPRIS = [
  { titre: "Tournage dans vos locaux", icone: "etincelle" },
  { titre: "Son, image et montage", icone: "grille" },
  { titre: "Vidéo et audio, libres d’usage", icone: "coche" },
] as const;

export const TITRE_COMMENT = { avant: "Comment ça ", accent: "se passe" } as const;
export const ETAPES = [
  { titre: "Vous demandez", appui: "Quelques informations et votre ville.", icone: "stylo" },
  {
    titre: "Nous fixons une date",
    appui: "Nous vous rappelons pour caler un créneau.",
    icone: "calendrier",
  },
  {
    titre: "Nous tournons dans vos locaux",
    appui: "Avec le matériel, dans vos locaux.",
    icone: "personnes",
  },
] as const;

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
    r: "Dans vos locaux : indiquez votre ville dans le formulaire, l’équipe vous répond par e-mail ou par téléphone.",
  },
];
export const LIENS_FAQ = [
  { href: "/fr/contact", nom: "Poser une question à l’équipe" },
  { href: "/fr/a-propos", nom: "Qui est Axion-IA.com" },
  { href: "/fr/politique-confidentialite", nom: "Politique de confidentialité" },
] as const;

export const FINAL = {
  titre: { avant: "Votre histoire mérite un ", accent: "micro" },
  appui: "Dites-nous où se trouve votre entreprise.",
  bouton: "Demander un tournage",
} as const;

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Podcast dirigeants", href: CHEMIN },
] as const;
