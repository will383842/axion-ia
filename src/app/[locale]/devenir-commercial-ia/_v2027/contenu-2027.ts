/**
 * Landing « Devenir collaborateur : apporteur d'affaires » v2027, textes (maquette `41-landing-apporteurs`, 17/12/2026).
 * Aucun prix ni montant n'est tapé ici : la commission vient de `pricing.ts` (via `chiffres.ts`), les primes de
 * `primes-2027.ts`. Vocabulaire du lexique : « palier » et « prime » (jamais « challenge », « objectif », « classement »),
 * jamais « parrainage », jamais « Présenter un contact ». « Apporteur d'affaires » est permis ici : c'est le côté
 * recrutement (jamais sur un support vu par un client).
 */
import { COMMISSIONS_PUBLIQUES_AFFICHEES } from "@/content/recrutement/commission-publique";
import { chiffresApporteurs } from "@/components/recrutement/landings/chiffres";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";

import { PALIERS_DU_MOIS, PALIER_MAX, PREMIERS_PAS } from "./primes-2027";

export const CLE_PAGE = "landing-apporteurs" as const;
export const CHEMIN = "/devenir-commercial-ia";
export const RESERVATION = "/fr/appel/apporteur";
export const LIBELLE_BOUTON = "Devenir collaborateur Axion-IA.com";
export const DATE_MAJ_ISO = "2026-12-17";
export const DATE_MAJ_LISIBLE = "17 décembre 2026";

const NBSP = "\u00a0";
export const euros = (n: number): string =>
  `${n.toLocaleString("fr-FR").replace(/[\u202f\s]/g, NBSP)}${NBSP}€`;

const c = chiffresApporteurs();
/** Vrai tant que la commission de la Journée IA peut s'afficher chiffrée (interrupteur R7). */
export const COMMISSION_VISIBLE = COMMISSIONS_PUBLIQUES_AFFICHEES && c.commissionPublique;
export const COMMISSION = c.commission;

export const TITRE_META = "Devenir collaborateur : apporteur d’affaires | Axion-IA.com";
export const DESCRIPTION_META = COMMISSION_VISIBLE
  ? `Présentez des entreprises à Axion-IA.com : ${COMMISSION} HT à titre indicatif par Journée IA payée, une page web à votre nom, des primes et un espace personnel.`
  : "Présentez des entreprises à Axion-IA.com : une commission sur chaque Journée IA payée, une page web à votre nom, des primes et un espace personnel.";

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Devenir collaborateur", href: CHEMIN },
];

export const SURTITRE = "Apporteurs d’affaires";
export const H1: TexteAccent = { avant: "Présentez. ", accent: "Soyez payé." };
export const HERO = {
  court: "Sur chaque Journée IA payée, à titre indicatif.",
  long: "Montant donné à titre indicatif, pour chaque Journée IA vendue à une entreprise que vous présentez, une fois que le client a payé.",
  /** Sans montant public : phrase de repli (interrupteur R7 éteint). */
  sansMontant: "Une commission sur chaque Journée IA payée, détaillée dans votre contrat.",
  prudence:
    "Le montant perçu dépend uniquement des Journées IA réellement payées : aucun revenu n’est promis.",
  secondaire: "Comment ça marche",
};

export const COMMENT = {
  titre: { avant: "Comment ça ", accent: "marche" } as TexteAccent,
  etapes: [
    { titre: "Vous présentez", texte: "Une entreprise que vous connaissez." },
    { titre: "Nous rencontrons", texte: "Axion-IA.com prend le relais." },
    { titre: "Le client paie", texte: "La Journée IA est réalisée, puis payée." },
    {
      titre: "Vous êtes payé",
      texte: "Votre commission est versée par virement, selon votre contrat.",
    },
  ],
};

export const PAGE_WEB = {
  titre: { avant: "Votre ", accent: "page web" } as TexteAccent,
  court: "À votre nom. Prête à partager.",
  long: "Une page à votre nom, prête à partager par message ou carte de visite.",
  legende: "Exemple d’une page d’apporteur",
};

export const PRIMES = {
  titre: { avant: "Les ", accent: "primes" } as TexteAccent,
  court: "Des primes en plus, à titre indicatif.",
  long: "Des primes en plus de votre commission, sur les Journées IA payées. Montants donnés à titre indicatif.",
  cartes: [
    {
      id: "premiers-pas",
      titre: "Premiers pas",
      gros: euros(PREMIERS_PAS.maxEur),
      texte: `HT au plus, à ${euros(PREMIERS_PAS.parJourneeEur)} HT par Journée, jusqu’à ${PREMIERS_PAS.journees} Journées, dans vos ${PREMIERS_PAS.jours} premiers jours`,
    },
    {
      id: "paliers",
      titre: "Paliers du mois",
      gros: euros(PALIER_MAX.montantEur),
      texte: `${PALIERS_DU_MOIS.map((p) => `${euros(p.montantEur)} HT à ${p.journees} Journées`).join(", ")}`,
    },
    {
      id: "annee",
      titre: "Toute l’année",
      gros: "Chaque mois",
      texte: "les mêmes paliers, chaque mois",
    },
  ],
  /** Rappel posé sous les cartes de primes, au plus près des montants : même phrase que le premier écran. */
  prudence: HERO.prudence,
  regle: "Journée IA apportée et payée",
  detail:
    "Une prime n’existe que pour une Journée IA apportée par vous et payée en entier par l’entreprise. Dans un même mois, seul le plus haut palier atteint est payé. Les conditions de chaque prime sont dans son règlement.",
  legende: "Écran des primes dans l’espace apporteur",
};

export const ESPACE = {
  titre: { avant: "Votre ", accent: "espace" } as TexteAccent,
  court: "Tout suivre, au même endroit.",
  long: "Vos entreprises, vos commissions et vos primes, au même endroit.",
  legende: "Accueil de l’espace apporteur",
};

/** Liens de l'ancienne page conservés (aucune perte de maillage) : la Journée IA, et le retour au dossier d'un apporteur. */
export const LIENS = {
  journee: { href: "/fr/journee-ia", libelle: "Voir la Journée IA" },
  dossier: {
    href: "/apporteur/dossier/retrouver",
    libelle: "Déjà apporteur ? Retrouver mon dossier",
  },
};

export const COMMISSIONS = {
  titre: { avant: "Votre ", accent: "commission" } as TexteAccent,
  /** « à titre indicatif » reste VISIBLE à côté du montant (Williams, 11/11/2026). */
  libelle: "sur chaque Journée IA payée, à titre indicatif",
  /** Rappel de prudence repris du balisage JobPosting (texte visible = texte balisé). */
  regle:
    "Elle vous est due quand l’entreprise a réglé sa facture ; elle est réduite au prorata en cas de remise et reprise en cas d’avoir.",
};

export const COMMENCER = {
  titre: { avant: "Pour ", accent: "commencer" } as TexteAccent,
  items: ["Un SIREN", "Un contrat", "Votre espace"],
  statut:
    "Vous intervenez comme indépendant, dans le cadre d’un contrat d’apport d’affaires : ce n’est pas un contrat de travail, sans horaires, sans exclusivité, sans frais d’entrée.",
};

export const FAQ_TITRE = "Questions fréquentes";

export interface QuestionApporteur {
  q: string;
  r: string;
}

/** Les quatre questions de la maquette, puis celles de l'ancienne page (aucune perte de FAQ). */
export const FAQ: ReadonlyArray<QuestionApporteur> = [
  {
    q: "Faut-il une entreprise pour devenir collaborateur Axion-IA.com ?",
    r: "Oui : vous intervenez comme indépendant (micro-entreprise ou société) et le contrat se signe avec un numéro SIREN valide et actif. Sans SIREN, nous vous expliquons comment créer une micro-entreprise en quelques jours.",
  },
  {
    q: "Quand suis-je payé ?",
    r: "Quand l’entreprise a réglé la totalité de sa facture, la commission vous est due et elle est versée par virement. En cas de remise accordée à l’entreprise, elle est réduite au prorata ; en cas d’avoir total, elle est annulée ; en cas d’avoir partiel, elle est réduite au prorata.",
  },
  {
    q: "Les primes concernent-elles toutes les prestations ?",
    r: "Non. Elles portent sur les Journées IA que vous avez apportées et que l’entreprise a payées en entier. Les autres ventes gardent leur commission normale et ne comptent dans aucun palier.",
  },
  {
    q: "Qui rencontre l’entreprise ?",
    r: "Axion-IA.com prend le relais après votre présentation : nous menons le rendez-vous, le devis et la facturation.",
  },
  {
    q: "Faut-il connaître l’IA ?",
    r: "Non. Vous présentez ; nous nous occupons des explications, de la démonstration et de la journée elle-même.",
  },
  {
    q: "Combien puis-je gagner ?",
    r: COMMISSION_VISIBLE
      ? `À titre indicatif, ${COMMISSION} HT sur chaque Journée IA payée, selon le contrat, plus les primes décrites sur cette page. Cela dépend des entreprises que vous présentez et de celles qui signent : sans exclusivité, sans frais d’entrée, à votre rythme. Aucun revenu n’est promis.`
      : "Une commission sur chaque Journée IA payée, détaillée dans votre contrat, plus les primes décrites sur cette page. Cela dépend des entreprises que vous présentez et de celles qui signent : sans exclusivité, sans frais d’entrée, à votre rythme. Aucun revenu n’est promis.",
  },
  {
    q: "Y a-t-il des frais, un quota, une exclusivité ?",
    r: "Non, aucun des trois. Vous gardez votre activité et votre rythme.",
  },
  {
    q: "Que se passe-t-il après ma demande ?",
    r: "Vous réservez un échange de 15 minutes en visio, sans CV, directement en ligne. Vous recevez un e-mail de confirmation, puis, si nous poursuivons ensemble, un contrat à lire avant de signer.",
  },
  {
    q: "Puis-je en parler sur mes réseaux ?",
    r: "Oui, en vous présentant comme apporteur d’affaires indépendant, sans annoncer de prix ni de promesse, sans utiliser notre logo comme avatar et sans envoi en masse. Le prix et les conditions, c’est nous qui les présentons.",
  },
];

export const APPEL_FINAL = {
  titre: { avant: "Prêt à ", accent: "présenter", apres: "\u00a0?" } as TexteAccent,
};
export const STATUT_PIED =
  "Les collaborateurs d’Axion-IA.com exercent sous leur propre statut professionnel.";
