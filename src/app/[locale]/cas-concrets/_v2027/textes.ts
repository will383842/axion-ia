/**
 * Textes ÉCRITS pour les pages des cas concrets (titres de section, libellés, hub, questions du hub).
 * Les textes des cas, eux, viennent du catalogue et ne sont jamais réécrits.
 * Tout ce fichier est relu par un test contre les tournures interdites en public (consigne du 22/12).
 * Ordre du message : le gain, puis la tâche, puis le moyen. Aucun chiffre, aucune promesse.
 */
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import type { CasConcret, OffreLiee } from "@/lib/cas-concrets/types";

export const CLE_FEUILLE_CAS = "cas-concret";
export const CLE_FEUILLE_HUB = "cas-concrets";

export const APPEL = { href: "/fr/appel", libelle: "Réserver un appel" } as const;
export const MICRO_APPEL = "Un échange gratuit avec une personne de l'équipe.";

/** Titres de section d'une page de cas (H2 : 8 mots au plus). */
export const SECTIONS = {
  gain: { avant: "Ce que vous y ", accent: "gagnez", apres: "" },
  situation: { avant: "La situation de ", accent: "départ", apres: "" },
  moyen: { avant: "Ce que nous mettons en ", accent: "place", apres: "" },
  main: { avant: "Ce qui reste entre vos ", accent: "mains", apres: "" },
  formation: { avant: "Ce que votre équipe ", accent: "apprend", apres: "" },
  questions: { avant: "Vos ", accent: "questions", apres: " sur ce cas" },
  proches: { avant: "D'autres cas concrets ", accent: "proches", apres: "" },
  appel: { avant: "Parlons de votre ", accent: "situation", apres: "" },
} as const satisfies Record<string, TexteAccent>;

export const LIBELLES = {
  tache: "La tâche concernée",
  ligne: "La ligne de vos comptes qui bouge",
  resultat: "Résultat pour l'entreprise",
  etapes: "Les étapes, dans l'ordre",
  pourQui: "Pour qui",
  tailles: "Taille",
  formes: "Organisation",
  secteurs: "Activités",
  offres: "Pour aller plus loin",
  enBref: "En bref",
  extrait: "Vos comptes",
  avant: "Aujourd'hui",
  aLireAussi: "À lire aussi",
  /* Pages à contenu enrichi (spécification GEO) : libellés courts, comptés dans les mots communs. */
  fictif: "Données fictives",
  demoEntree: "Au départ",
  demoRegle: "La règle",
  demoRole: "Ce que fait l'IA",
  prerequis: "Ce qu'il faut au départ",
  limites: "Quand cela ne marche pas",
  source: "Source :",
  publieLe: "publié le",
  publieEn: "publié en",
  consulteLe: "consulté le",
} as const;

/** Suite de la réponse courte : qui, où. Le résumé du cas vient avant, tel quel. */
export const SUITE_EN_BREF =
  "Un exemple type de ce qu'Axion-IA.com met en place, partout en France.";

export const APPEL_FINAL = {
  texte: "Décrivez votre activité. Nous regardons avec vous ce qui peut être mis en place.",
  devis: "Mise en place : sur devis, après un échange.",
  lieu: "Axion-IA.com intervient partout en France.",
} as const;

export const PIED = {
  maj: "Page mise à jour le",
  qui: { href: "/fr/a-propos", libelle: "Qui est Axion-IA.com" },
  tous: { href: "/fr/cas-concrets", libelle: "Tous les cas concrets" },
} as const;

export const NOM_TAILLE: Readonly<Record<CasConcret["tailles"][number], string>> = {
  personne_seule: "Dirigeant seul",
  couple: "Entreprise tenue à deux",
  "2_a_10": "2 à 10 personnes",
  "11_a_50": "11 à 50 personnes",
  "51_a_250": "51 à 250 personnes",
  toutes: "Toutes les tailles",
};

export const NOM_FORME: Readonly<Record<CasConcret["formes_organisation"][number], string>> = {
  entreprise: "Entreprises",
  association: "Associations",
  federation: "Fédérations",
  groupement: "Groupements",
  cooperative: "Coopératives",
  collectivite: "Collectivités",
  administration: "Administrations",
  toutes: "Toutes les organisations",
};

/** Offres liées : adresse de la page de l'offre et une ligne. Le nom de l'accompagnement n'est pas tranché. */
export const OFFRES: Readonly<Record<OffreLiee, { href: string; nom: string; ligne: string }>> = {
  journee_ia: {
    href: "/fr/journee-ia",
    nom: "La Journée IA",
    ligne: "La porte d'entrée pour choisir par où commencer.",
  },
  formation: {
    href: "/fr/formations",
    nom: "Formations IA en entreprise",
    ligne: "Concrètes, sur les tâches de votre équipe.",
  },
  integration: {
    href: "/fr/implementation",
    nom: "Mise en place",
    ligne: "Sur devis, après un échange.",
  },
  accompagnement: {
    href: "/fr/un-a-un",
    nom: "Accompagnement du dirigeant",
    ligne: "Un appui pour décider et avancer.",
  },
};

/** Situations visibles d'emblée sur le hub ; les autres sont dans un bloc à ouvrir. */
export const SITUATIONS_VISIBLES = 6;

/* ── Hub ──────────────────────────────────────────────────────────────────────────────────────────────────────────── */

export const HUB = {
  situations: { titre: "Partir de votre situation", autres: "Voir les autres situations" },
  fil: "Cas concrets",
  h1: {
    avant: "Cas concrets\u00a0: ce\u00a0que votre entreprise peut y ",
    accent: "gagner",
    apres: "",
  },
  appui: "Choisissez un gain. Voyez la tâche, puis le moyen.",
  enBref:
    "Axion-IA.com transforme les TPE, les PME, les associations et les collectivités, partout en France. Chaque cas concret montre d'abord le gain (marges, charges de personnel, chiffre d'affaires, productivité, rentabilité), puis la tâche, puis le moyen. Ce sont des exemples types.",
  titreMeta: "Cas concrets : marges, charges, ventes · Axion-IA.com",
  descriptionMeta:
    "Cas concrets classés par gain : marges, charges de personnel, chiffre d'affaires, productivité, rentabilité. Pour TPE, PME, associations, collectivités.",
  boutonListe: "Voir les cas concrets",
  titreListe: { avant: "Trouvez les cas qui vous ", accent: "ressemblent", apres: "" },
  filtres: {
    gain: "Par gain",
    secteur: "Par secteur",
    fonction: "Par fonction",
    taille: "Par taille",
    tout: "Tout voir",
    retirer: "Retirer les filtres",
  },
  vide: "Aucun cas concret publié ne correspond encore à ces filtres.",
  intercalaire: {
    titre: "Votre situation n'est pas dans la liste ?",
    texte: "Décrivez-la à une personne de l'équipe.",
  },
  lire: {
    titre: { avant: "Comment lire un ", accent: "cas", apres: "" },
    etapes: [
      {
        nom: "Le gain",
        texte: "Ce que l'entreprise y gagne, et la ligne de ses comptes qui bouge.",
      },
      { nom: "La tâche", texte: "Le travail concerné, tel qu'il se fait aujourd'hui." },
      {
        nom: "Le moyen",
        texte: "Ce que nous mettons en place, et ce qui reste validé par une personne.",
      },
    ],
  },
  faqTitre: { avant: "Vos ", accent: "questions", apres: "" },
  pagination: {
    nom: "Pages de la liste",
    precedente: "Page précédente",
    suivante: "Page suivante",
  },
} as const;

/** Questions du hub : réponse courte, la première phrase répond seule. */
export const FAQ_HUB: ReadonlyArray<QuestionFaq> = [
  {
    q: "Ces cas concrets viennent-ils de clients réels ?",
    r: "Non : chaque cas concret est un exemple type, non tiré d'un client réel. Il décrit une situation courante, la tâche concernée et ce qu'Axion-IA.com peut mettre en place. Vous n'y trouverez ni nom d'entreprise, ni témoignage, ni chiffre de gain promis : le résultat dépend de votre situation.",
  },
  {
    q: "L'IA est-elle le sujet de ces cas concrets ?",
    r: "Non : le sujet de chaque cas concret est ce que l'entreprise y gagne. Marges, charges de personnel, chiffre d'affaires, productivité et rentabilité viennent d'abord. L'IA et les automatisations sont des moyens, choisis après avoir regardé la tâche. Chaque cas dit aussi ce qui reste validé par une personne.",
  },
  {
    q: "Ces cas concrets valent-ils pour une association ou une collectivité ?",
    r: "Oui : des cas concrets concernent les associations, les fédérations, les collectivités et les administrations, en plus des TPE et des PME. Filtrez par secteur, par fonction ou par taille pour trouver les vôtres. Pour ces organisations, le gain se lit en budget, en délais et en service rendu.",
  },
  {
    q: "Par où commencer si ma situation n'y figure pas ?",
    r: "Le premier pas est un échange avec une personne de l'équipe Axion-IA.com. Vous décrivez votre activité, nous regardons avec vous vos comptes et votre fonctionnement réel, puis nous disons ce qui peut être mis en place dans votre entreprise. La mise en place se fait sur devis, après un échange.",
  },
];

/**
 * Date lisible en français (« 22 décembre 2026 ») à partir de AAAA-MM-JJ. Une date sans jour ou sans mois reste
 * incomplète (« septembre 2026 », « 2026 ») : on n'invente pas ce que la source ne dit pas.
 */
export function dateLisible(iso: string): string {
  const mois = [
    "janvier",
    "février",
    "mars",
    "avril",
    "mai",
    "juin",
    "juillet",
    "août",
    "septembre",
    "octobre",
    "novembre",
    "décembre",
  ];
  const [a, m, j] = iso.split("-").map(Number);
  if (m === undefined) return String(a);
  if (j === undefined) return `${mois[m - 1]} ${a}`;
  const jour = j === 1 ? "1er" : String(j);
  return `${jour} ${mois[(m ?? 1) - 1]} ${a}`;
}
