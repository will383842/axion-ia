// La FICHE A4 « Transformer votre structure avec l'IA » (une page), version apporteur ET version client.
// Module PUR (aucune base, aucun rendu) : les textes, et le modèle de la bande d'appel (celui de l'affiche
// Journée IA : `ModeleAffiche`).
//
// Ce que la fiche dit : ce qu'Axion-IA.com APPORTE, pas la technique. On part du FONCTIONNEMENT de la structure
// (poste par poste), on regarde ce qui coûte du temps et de l'argent, on construit le bon outil (ce qui se fait
// tout seul : automatisations, intégrations, assistants), puis on MESURE (heures rendues, euros par an). On commence
// par la Journée IA, puis la mise en place.
//
// Sources de chaque terme (aucun chiffre inventé) :
//   · automatisations, intégrations, assistants : `content/automatisations.ts` (« tri et réponse automatique des
//     mails », « relance automatique des avis ») et la fiche S07 `fiches/mise-en-place.ts` (« des assistants qui
//     prennent en charge des tâches répétitives », « vos logiciels reliés entre eux, sans ressaisie », « lecture,
//     tri et rédaction de vos documents courants ») ;
//   · la Journée IA, ses trois moments, 15 personnes, le délai du rapport, le plan sur 90 jours, la déduction sous
//     60 jours : `affiche-journee-ia.ts` et `content/journee-ia-commun.ts` (importés, jamais recopiés) ;
//   · l'exemple de calcul : chiffres FICTIFS annoncés comme tels, « non garanti » (même règle que l'affiche) ;
//   · aucun prix en dur : le prix de la journée n'est pas dit ici, la déduction cite les conditions communes.
// Règles : aucun point d'exclamation, jamais « garanti » sauf « non garanti », jamais « obligatoire », « TPE et
// PME » jamais seuls, aucun prénom d'apporteur dans la version client.

import { DELAI_RAPPORT_JOURS_OUVRES, EXEMPLE_TYPE } from "@/content/journee-ia-commun";
import { CONDITIONS_DEDUCTION_COURT } from "@/content/journee-ia-commun";
import { EFFECTIF_MAX } from "@/content/formations/effectif";
import { formatAmount } from "@/content/pricing";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import { SITE_URL } from "@/lib/site-url";

import { NB, type ModeleAffiche, modeleAfficheClient } from "./affiche-journee-ia";

export { CLE_FICHE_TRANSFORMER_STRUCTURE } from "./catalogue";

/** Le titre retenu, et deux variantes proposées à Will (la PR les liste). */
export const TITRE_FICHE = { gras: "Transformer votre structure ", em: "avec l'IA" } as const;
export const TITRE_DOCUMENT = "Transformer votre structure avec l'IA · Axion-IA.com";
export const VARIANTES_TITRE: readonly string[] = [
  "Votre fonctionnement, transformé par l'IA",
  "L'IA construite sur votre façon de travailler",
];

/** La ligne de mots : toutes les structures, écrites visiblement en haut de la fiche. */
export const STRUCTURES: readonly string[] = [
  "TPE",
  "PME",
  "ETI",
  "association",
  "organisation",
  "fédération",
  "confédération",
  "collectivité",
  "établissement",
];

export const HERO = {
  cible: "Toutes les structures, partout en France",
  accroche1: "On part de ",
  accroche2: "votre fonctionnement",
  accroche3: ". On construit l'outil qui lui correspond.",
  jetons: ["Des heures rendues", "Des euros par an", "Des tâches qui se font toutes seules"],
} as const;

/** Les quatre pas, dans l'ordre. */
export const TITRE_PAS = { gras: "De votre fonctionnement ", em: "à votre résultat" } as const;
export const PAS: readonly { n: string; titre: string; texte: string }[] = [
  {
    n: "1",
    titre: "Votre fonctionnement",
    texte: "Comment travaille votre structure, poste par poste.",
  },
  {
    n: "2",
    titre: "Ce qui vous coûte",
    texte: "Où partent vos heures et vos euros : tâches répétées, ressaisies, relances à la main.",
  },
  { n: "3", titre: "Le bon outil", texte: "Construit pour vous, d'après votre fonctionnement." },
  { n: "4", titre: "La transformation", texte: "Mesurée : des heures rendues, des euros par an." },
];

/** Le bon outil, dit sans jargon : « ce qui se fait tout seul ». */
export const TITRE_OUTIL = { gras: "Le bon outil : ", em: "ce qui se fait tout seul" } as const;
export const OUTILS: readonly { mot: string; titre: string; texte: string }[] = [
  {
    mot: "Automatisations",
    titre: "Les tâches répétées",
    texte: "Le tri des mails, la relance, le compte rendu : préparés sans vous.",
  },
  {
    mot: "Intégrations",
    titre: "Vos logiciels",
    texte: "Reliés entre eux, sans ressaisie.",
  },
  {
    mot: "Assistants",
    titre: "Vos réponses et vos documents",
    texte: "Lire, trier, rédiger, répondre, y compris la nuit sur votre site.",
  },
];
export const PHRASE_OUTIL = "Aucun outil n'est posé d'avance : chacun suit votre fonctionnement.";

/** L'exemple de calcul (chiffres fictifs) : 3 personnes, 2 h par semaine, 30 € de l'heure. */
const EX_PERSONNES = 3;
const EX_HEURES = 2;
const EX_TAUX = 30;
const EX_HEURES_AN = EX_PERSONNES * EX_HEURES * EXEMPLE_TYPE.semainesTravaillees;
const EX_EUROS_AN = EX_HEURES_AN * EX_TAUX;
const eur = (n: number): string =>
  formatAmount(n, "fr", { compact: true }).replace(/[\s\u202f]/g, NB);

export const MESURE = {
  titre1: "La transformation, ",
  titre2: "mesurée",
  heures: { grand: `${EX_HEURES_AN}${NB}h`, bas: "rendues par an" },
  euros: { grand: eur(EX_EUROS_AN), bas: "par an" },
  chapeau: "Des heures, puis des euros : chaque gain se chiffre ligne par ligne, avant de décider.",
  exemple: `Exemple de calcul, non garanti. Chiffres fictifs${NB}: ${EX_PERSONNES}${NB}personnes × ${EX_HEURES}${NB}h gagnées par semaine × ${EXEMPLE_TYPE.semainesTravaillees}${NB}semaines × ${EX_TAUX}${NB}€/h = ${eur(EX_EUROS_AN)} par an. Les vôtres : tâche par tâche, dans votre rapport.`,
} as const;

/** Comment on commence : la Journée IA, puis la mise en place. */
export const TITRE_DEPART = { gras: "Comment ", em: "on commence" } as const;
export const DEPART: readonly {
  n: string;
  titre: string;
  lignes: readonly string[];
  fin?: string;
}[] = [
  {
    n: "1",
    titre: "La Journée IA, la porte d'entrée",
    lignes: [
      `Le matin, l'audit de vos tâches, chez${NB}vous.`,
      `L'après-midi, la formation de vos équipes (jusqu'à${NB}${EFFECTIF_MAX}).`,
      `Votre rapport chiffré, sous ${DELAI_RAPPORT_JOURS_OUVRES}${NB}jours ouvrés.`,
    ],
  },
  {
    n: "2",
    titre: "La mise en place",
    lignes: [
      "L'outil construit d'après votre rapport, puis mis en service avec vos équipes.",
      "Le prix de la Journée IA est déduit de la suite.",
    ],
    fin: "*",
  },
];

const sirenEspace = IDENTITE_LEGALE.siren.replace(/(\d{3})(?=\d)/g, `$1${NB}`);
export const MENTION = {
  etoile: "*",
  corps: ` ${CONDITIONS_DEDUCTION_COURT} Conditions${NB}: axion-ia.com/conditions-generales. ${IDENTITE_LEGALE.legalName}, RCS ${IDENTITE_LEGALE.ville} ${sirenEspace}.`,
} as const;

/** La bande d'appel en VERSION CLIENT : aucune personne, mais le site (QR vers l'appel), jamais de paiement. */
export const APPEL_FICHE_CLIENT = {
  titre: "Parlons-en : ",
  suite: "un premier échange.",
  sans: "Gratuit, sans engagement, en visio ou par téléphone.",
  adresse: "Axion-IA.com · axion-ia.com/appel",
  legendeQr: "Axion-IA.com",
} as const;

/** Version client : le modèle de l'affiche (sans apporteur) + le QR vers la réservation d'un échange sur le site. */
export function modeleFicheTransformerClient(): ModeleAffiche {
  return {
    ...modeleAfficheClient(),
    urlQr: `${SITE_URL}/fr/appel`,
    legendeQr: APPEL_FICHE_CLIENT.legendeQr,
  };
}

/** Tout le texte imprimé, à plat (pour les tests de mots interdits). */
export function toutLeTexte(): string {
  return [
    TITRE_FICHE.gras + TITRE_FICHE.em,
    STRUCTURES.join(" "),
    HERO.cible,
    HERO.accroche1 + HERO.accroche2 + HERO.accroche3,
    ...HERO.jetons,
    TITRE_PAS.gras + TITRE_PAS.em,
    ...PAS.flatMap((p) => [p.titre, p.texte]),
    TITRE_OUTIL.gras + TITRE_OUTIL.em,
    ...OUTILS.flatMap((o) => [o.mot, o.titre, o.texte]),
    PHRASE_OUTIL,
    MESURE.titre1 + MESURE.titre2,
    MESURE.heures.grand,
    MESURE.heures.bas,
    MESURE.euros.grand,
    MESURE.euros.bas,
    MESURE.chapeau,
    MESURE.exemple,
    TITRE_DEPART.gras + TITRE_DEPART.em,
    ...DEPART.flatMap((d) => [d.titre, ...d.lignes]),
    MENTION.etoile + MENTION.corps,
    APPEL_FICHE_CLIENT.titre + APPEL_FICHE_CLIENT.suite,
    APPEL_FICHE_CLIENT.sans,
    APPEL_FICHE_CLIENT.adresse,
  ]
    .join("\n")
    .replace(/\u00A0/g, " ");
}
