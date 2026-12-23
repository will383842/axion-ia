import { prixJourneeIa } from "@/content/offre";
import type { Picto } from "@/components/pages-2027/ressources/commun";

/**
 * Textes de la cartographie v2027 (maquette `40-actualites-connaissances/maquette-cartographie.html`).
 * Ce que dit la maquette est repris tel quel, sauf ce que le registre interdit (aucun délai de rapport, aucune
 * durée du premier échange). Le prix est LU de `pricing.ts` (`prixJourneeIa`), jamais écrit.
 */
export const PATH_2027 = "/cartographie";
export const DATE_MAJ_2027 = "2026-12-20";

export const TITRE_2027 = "Cartographie IA de l’entreprise, sur place · Axion-IA.com";
export const DESCRIPTION_2027 =
  "La cartographie IA passe votre entreprise en revue service par service, dans vos locaux, et repère vos gains. Le rapport les chiffre en heures et en euros.";
export const OG_IMAGE_ALT_2027 =
  "La cartographie de l’entreprise d’Axion-IA.com : service par service, gains classés par priorité";

export const BREF_2027 =
  "Axion-IA.com passe votre entreprise en revue service par service, dans vos locaux. Un spécialiste de l’équipe repère où l’IA vous fait gagner du temps, et le rapport chiffre ces gains en heures et en euros.";

export const SERVICES_2027: ReadonlyArray<{ nom: string; exemple: string; picto: Picto }> = [
  { nom: "Direction", exemple: "Tableaux de bord, veille", picto: "balance" },
  { nom: "Commercial", exemple: "Appels d’offres, relances", picto: "dossier" },
  { nom: "Administratif", exemple: "Factures, rapprochements", picto: "euro" },
  { nom: "Production", exemple: "Stocks, commandes", picto: "engrenage" },
  { nom: "Accueil et clients", exemple: "Tri des messages", picto: "telephone" },
  { nom: "Ressources humaines", exemple: "Candidatures, accueil", picto: "personnes" },
];

export const JALONS_2027 = [
  {
    moment: "Avant la journée",
    texte: "Un échange pour cadrer la journée ; nous préparons le reste.",
  },
  { moment: "Le matin", texte: "La cartographie, service par service." },
  { moment: "Le soir", texte: "Les priorités classées avec vous." },
  { moment: "Ensuite", texte: "Le rapport complet." },
] as const;

export const RECU_2027: ReadonlyArray<{ titre: string; texte: string; picto: Picto }> = [
  { titre: "Des priorités classées", texte: "Vous savez par où commencer.", picto: "coche" },
  {
    titre: "Un rapport chiffré",
    texte: "Gains en heures et en euros, tâche par tâche.",
    picto: "euro",
  },
  {
    titre: "Vos équipes formées",
    texte: "L’après-midi, jusqu’à 15 personnes.",
    picto: "personnes",
  },
];

/** Exemple d'illustration : mêmes lignes que la page de la Journée IA (source unique `journee-ia/contenu.ts`). */
export const NOTE_EXEMPLE_2027 =
  "Gains classés du plus grand au plus petit (heures d’illustration par semaine).";
export const NOTE_FICTIF_2027 = "Exemple d’illustration : ce n’est pas un résultat client.";

export const FAQ_2027 = [
  {
    q: "Qu’est-ce que la cartographie de l’entreprise ?",
    r: "C’est le matin de la Journée IA : un spécialiste de l’équipe Axion-IA.com passe votre entreprise en revue, service par service, dans vos locaux, et repère où l’IA vous fait gagner du temps.",
  },
  {
    q: "Par où commencer avec l’IA dans une entreprise ?",
    r: "Pour commencer avec l’IA dans une entreprise, partez de vos tâches, pas d’un outil. La cartographie les passe en revue service par service, les classe par gain, et le rapport les chiffre en heures et en euros.",
  },
  {
    q: "Que reçoit-on à la fin ?",
    r: "Un rapport chiffré en heures et en euros, avec les tâches classées par priorité.",
  },
  {
    q: "Faut-il choisir un outil avant ?",
    r: "Non. L’outil vient après la tâche : la cartographie classe d’abord vos tâches par gain, et ce n’est qu’ensuite que l’on regarde quel outil, parmi ceux de la page Outils IA, convient pour chacune.",
  },
  {
    q: "Comment commencer ?",
    r: "Par un échange, en visio ou par téléphone, gratuit et sans engagement. Il sert à comprendre votre entreprise avant de décider quoi que ce soit.",
  },
] as const;

export const SUITE_2027 = [
  { nom: "L’audit IA", href: "/fr/audit" },
  { nom: "La Journée IA", href: "/fr/journee-ia" },
  { nom: "Les guides pour dirigeants", href: "/fr/guides" },
  { nom: "Les outils IA", href: "/fr/stack-ia" },
] as const;

/** Phrase d'appui du dernier écran : le prix vient du registre. */
export const LIGNE_FINALE_2027 = `La Journée IA : ${prixJourneeIa("fr")}, dans vos locaux, partout en France. Pour commencer : un échange, en visio ou par téléphone, gratuit et sans engagement.`;
