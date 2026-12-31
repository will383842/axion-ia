/**
 * Landing « Devenir collaborateur : apporteur d'affaires » v2027, textes (maquette `41-landing-apporteurs`, 17/12/2026).
 * Aucun prix ni montant n'est tapé ici : la commission vient de `pricing.ts` (via `chiffres.ts`). Les primes et les
 * challenges changent chaque mois : ni montant ni palier sur la page, elle renvoie à l'espace apporteur.
 * Vocabulaire du lexique : « prime » et « challenge » (jamais « palier », « objectif », « classement »),
 * jamais « parrainage », jamais « Présenter un contact ». « Apporteur d'affaires » est permis ici : c'est le côté
 * recrutement (jamais sur un support vu par un client).
 */
import { COMMISSIONS_PUBLIQUES_AFFICHEES } from "@/content/recrutement/commission-publique";
import {
  JOURNEES_CARTE_DIX,
  chiffresApporteurs,
  commissionPourJournees,
  tauxMiseEnService,
} from "@/components/recrutement/landings/chiffres";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";

export const CLE_PAGE = "landing-apporteurs" as const;
export const CHEMIN = "/devenir-commercial-ia";
export const RESERVATION = "/fr/appel/apporteur";
export const LIBELLE_BOUTON = "Devenir collaborateur Axion-IA.com";
export const DATE_MAJ_ISO = "2026-12-30";
export const DATE_MAJ_LISIBLE = "30 décembre 2026";

const c = chiffresApporteurs();
/** Vrai tant que la commission de la Journée IA peut s'afficher chiffrée (interrupteur R7). */
export const COMMISSION_VISIBLE = COMMISSIONS_PUBLIQUES_AFFICHEES && c.commissionPublique;
export const COMMISSION = c.commission;

export const TITRE_META = "Devenir apporteur d’affaires IA · Axion-IA.com";
export const DESCRIPTION_META =
  "Devenez apporteur d’affaires indépendant pour Axion-IA.com : une commission sur chaque Journée IA payée, sans exclusivité ni frais d’entrée. Postulez.";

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

/** Ce que montre une carte : sa condition est DANS la carte, jamais en note. */
export interface CarteUnOuDix {
  id: "un" | "dix";
  titre: string;
  /** `null` : interrupteur R7 éteint, aucun montant. */
  montant: string | null;
  condition: string;
  mention: string;
}

/** Toujours affichée avec la mention qui suit, sous le même montant. */
const PAR_JOURNEE = "par Journée IA payée par le client";
const MENTION_CARTE = COMMISSION_VISIBLE
  ? "À titre indicatif, selon votre contrat"
  : "Montant détaillé dans votre contrat";

/** Taux des frais de mise en service ; `null` : éteint, ou absent de `pricing.ts`. */
export const TAUX_MISE_EN_SERVICE = COMMISSION_VISIBLE ? tauxMiseEnService() : null;

/** Suite de la phrase « combien » ; vide si le taux ne s'affiche pas. */
const PART_MISE_EN_SERVICE = TAUX_MISE_EN_SERVICE
  ? ` et ${TAUX_MISE_EN_SERVICE} du montant HT des frais de mise en service payés par le client`
  : "";

export const UN_OU_DIX = {
  titre: { avant: "Et autour de ", accent: "vous", apres: "\u00a0?" } as TexteAccent,
  cartes: [
    {
      id: "un",
      titre: "Vous connaissez un dirigeant\u00a0?",
      montant: COMMISSION_VISIBLE ? COMMISSION : null,
      condition: COMMISSION_VISIBLE ? PAR_JOURNEE : `Une commission ${PAR_JOURNEE}`,
      mention: MENTION_CARTE,
    },
    {
      id: "dix",
      titre: "Vous en connaissez dix\u00a0?",
      montant: COMMISSION_VISIBLE ? commissionPourJournees(JOURNEES_CARTE_DIX) : null,
      condition: COMMISSION_VISIBLE
        ? "pour dix Journées IA payées par les clients"
        : "Dix commissions pour dix Journées IA payées par les clients",
      mention: MENTION_CARTE,
    },
  ] satisfies CarteUnOuDix[] as ReadonlyArray<CarteUnOuDix>,
  /** À part des deux cartes : une autre prestation, un autre calcul. */
  miseEnService: {
    titre: "Une mise en service ensuite\u00a0?",
    condition: "du montant HT des frais de mise en service, une fois payés par le client",
  },
  regle:
    "Connaître un dirigeant ne suffit pas\u00a0: sans vente payée par le client, pas de commission.",
  rythme: {
    avant: "Une fois par an ou ",
    fort: "500 fois",
    apres: "\u00a0: c’est vous qui choisissez.",
  },
};

export const PROFILS = {
  titre: { avant: "Trois ", accent: "profils", apres: ", et le vôtre\u00a0?" } as TexteAccent,
  cartes: [
    { titre: "Commerçants", texte: "Des dirigeants poussent la porte de votre commerce." },
    {
      titre: "Chefs d’entreprise",
      texte: "Vos fournisseurs et vos confrères dirigent aussi une entreprise.",
    },
    {
      titre: "Entreprises qui travaillent déjà avec des entreprises",
      texte: "Vos propres clients peuvent accueillir une Journée IA.",
    },
  ],
  /** Le lien n'est rendu que si le guide est ouvert (`liensComprendre`). */
  guide: "qui-peut-devenir-apporteur-d-affaires",
  lien: "Un autre métier\u00a0? Voir à qui cela convient",
};

export const COMMENT = {
  titre: { avant: "Comment ça ", accent: "marche" } as TexteAccent,
  etapes: [
    { titre: "Vous présentez", texte: "Une entreprise que vous connaissez." },
    { titre: "Nous rencontrons", texte: "Axion-IA.com prend le relais." },
    { titre: "Le client paie", texte: "L’entreprise règle La Journée IA en entier." },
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
  court: "Des primes et des challenges en plus.",
  long: "Des primes et des challenges en plus de votre commission, sur les Journées IA payées. Ils changent chaque mois.",
  /** Aucun montant ni palier ici : les primes et les challenges changent chaque mois (décision du dirigeant, 24/12/2026). */
  cartes: [
    {
      id: "mois",
      titre: "Chaque mois",
      gros: "Nouveau",
      texte: "de nouveaux challenges et de nouvelles primes",
    },
    {
      id: "espace",
      titre: "Dans votre espace",
      gros: "En clair",
      texte: "ceux du mois en cours, avec leur règlement",
    },
    {
      id: "regle",
      titre: "La règle",
      gros: "Journée\u00a0IA payée",
      texte: "une prime n’existe que pour une Journée IA apportée par vous et payée en entier",
    },
  ],
  regle: "Journée IA apportée et payée",
  detail:
    "Une prime n’existe que pour une Journée IA apportée par vous et payée en entier par l’entreprise. Les primes et les challenges changent chaque mois : ceux du mois en cours sont dans l’espace apporteur, avec leur règlement.",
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
    "Elle vous est due quand l’entreprise a réglé sa facture, selon les règles écrites dans votre contrat.",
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

export const QUESTION_RECHERCHE = "Axion-IA.com cherche-t-elle des apporteurs d’affaires ?";
export const QUESTION_COMBIEN = "Combien puis-je gagner ?";
/** Réponse sans le taux de mise en service : celle que garde la page « Rejoindre l'équipe ». */
export const REPONSE_COMBIEN_SANS_TAUX = COMMISSION_VISIBLE
  ? `À titre indicatif, ${COMMISSION} HT sur chaque Journée IA payée, selon le contrat. Des primes et des challenges peuvent s’y ajouter, selon leur règlement. Cela dépend des entreprises que vous présentez et de celles qui signent : sans exclusivité, sans frais d’entrée, à votre rythme. Aucun revenu n’est promis.`
  : "Une commission sur chaque Journée IA payée, détaillée dans votre contrat. Des primes et des challenges peuvent s’y ajouter, selon leur règlement. Cela dépend des entreprises que vous présentez et de celles qui signent : sans exclusivité, sans frais d’entrée, à votre rythme. Aucun revenu n’est promis.";

/** Les quatre questions de la maquette, puis celles de l'ancienne page (aucune perte de FAQ). */
export const FAQ: ReadonlyArray<QuestionApporteur> = [
  {
    q: "Faut-il une entreprise pour devenir collaborateur Axion-IA.com ?",
    r: "Oui : vous intervenez comme indépendant (micro-entreprise ou société) et le contrat se signe avec un numéro SIREN valide et actif. Sans SIREN, nous vous expliquons comment créer une micro-entreprise en quelques jours.",
  },
  {
    q: "Quand suis-je payé ?",
    r: "Quand l’entreprise a réglé la totalité de sa facture, la commission vous est due et elle est versée par virement. Toutes les règles sont écrites dans votre contrat, à lire avant de signer.",
  },
  {
    q: "Les primes concernent-elles toutes les prestations ?",
    r: "Non. Elles portent sur les Journées IA que vous avez apportées et que l’entreprise a payées en entier. Les autres ventes gardent leur commission normale et ne comptent ni pour les primes ni pour les challenges du mois.",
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
    q: QUESTION_RECHERCHE,
    r: "Oui. Axion-IA.com cherche des apporteurs d’affaires partout en France, parmi les commerçants, les chefs d’entreprise et les professionnels qui connaissent des dirigeants. Vous intervenez comme indépendant, avec un SIREN actif et un contrat d’apport d’affaires. Cette page résume les conditions ; le contrat, à lire avant de signer, les fixe.",
  },
  {
    q: QUESTION_COMBIEN,
    r: COMMISSION_VISIBLE
      ? `À titre indicatif, selon le contrat : ${COMMISSION} HT sur chaque Journée IA payée${PART_MISE_EN_SERVICE}. Des primes et des challenges peuvent s’y ajouter, selon leur règlement. Cela dépend des entreprises que vous présentez et de celles qui signent : sans exclusivité, sans frais d’entrée, à votre rythme. Aucun revenu n’est promis.`
      : "Une commission sur chaque Journée IA payée, détaillée dans votre contrat. Des primes et des challenges peuvent s’y ajouter, selon leur règlement. Cela dépend des entreprises que vous présentez et de celles qui signent : sans exclusivité, sans frais d’entrée, à votre rythme. Aucun revenu n’est promis.",
  },
  {
    q: "Y a-t-il des frais, un quota, une exclusivité ?",
    r: "Non, aucun des trois. Vous gardez votre activité et votre rythme.",
  },
  {
    q: "Que se passe-t-il après ma demande ?",
    r: "Vous réservez un premier échange en visio, sans CV, directement en ligne. Vous recevez un e-mail de confirmation, puis, si nous poursuivons ensemble, un contrat à lire avant de signer.",
  },
  {
    q: "Puis-je en parler sur mes réseaux ?",
    r: "Oui, en vous présentant comme apporteur d’affaires indépendant, sans promesse, sans utiliser notre logo comme avatar et sans envoi en masse. Vous pouvez citer le prix tel que la page de l’offre l’affiche, avec ses conditions, en précisant qu’il est hors taxes. Les conditions, c’est nous qui les présentons.",
  },
];

/**
 * Questions de `/apporteur-affaires` (annexe `facebook`, indexable) : AUCUNE n'est commune avec la page principale,
 * pour que les deux pages ne se fassent pas concurrence. Aucun montant ici. Ses autres textes :
 * `textes-apporteur-2027.ts`.
 */
export const FAQ_FACEBOOK: ReadonlyArray<QuestionApporteur> = [
  {
    q: "À qui penser en premier ?",
    r: "À une personne qui dirige et que vous saluez par son prénom. Elle peut tenir une entreprise, présider une association ou diriger un service dans une collectivité.",
  },
  {
    q: "Comment lancer la conversation sans réciter un argumentaire ?",
    r: "Demandez quelle tâche lui prend le plus de temps en ce moment. Écoutez la réponse. Proposez ensuite qu’une équipe vienne la regarder sur place.",
  },
  {
    q: "Et si la personne dit non ?",
    r: "Vous ne transmettez rien. La relation reste la même, et vous pourrez en reparler le jour où le sujet revient.",
  },
  {
    q: "Dois-je connaître le programme par cœur ?",
    r: "Non. Retenez deux choses : le matin, un audit du travail ; l’après-midi, une formation des équipes. Pour le reste, renvoyez vers la page de la Journée IA.",
  },
  {
    q: "Comment dire que je touche une commission ?",
    r: "Simplement : « Si cela aboutit, Axion-IA.com me rémunère. Vous ne me payez rien. » Signalez aussi à Axion-IA.com tout lien d’intérêt avec la personne.",
  },
  {
    q: "Que puis-je laisser sur le comptoir ou la table ?",
    r: "Une carte à imprimer, avec votre nom et un code QR personnel. Il mène à votre page web, où la personne peut vous écrire quand elle le souhaite.",
  },
  {
    q: "J’ai déjà un emploi : est-ce possible ?",
    r: "Relisez d’abord votre contrat de travail au sujet d’une seconde activité. Celle-ci s’exerce en indépendant (micro-entreprise ou société), partout en France.",
  },
];

export const APPEL_FINAL = {
  titre: { avant: "Prêt à ", accent: "présenter", apres: "\u00a0?" } as TexteAccent,
};
/** Identité de la société, lue dans la source légale unique. Page principale seulement. */
export const QUI_EST = {
  titre: "Qui est Axion-IA.com\u00a0?",
  texte: `Le site Axion-IA.com est édité par ${IDENTITE_LEGALE.legalName}, SIREN ${IDENTITE_LEGALE.siren.replace(/(\d{3})(?=\d)/g, "$1\u00a0")}. Avant toute signature, vous lisez le contrat, qui nomme cette société et donne l’adresse de son siège.`,
  lien: { href: "/fr/mentions-legales", libelle: "Lire les mentions légales" },
};
export const STATUT_PIED =
  "Les collaborateurs d’Axion-IA.com exercent sous leur propre statut professionnel.";

/**
 * Tous les textes du corps commun (`CorpsCommun.tsx`), hors boutons, liens et questions. Une page qui a les siens en
 * passe un autre jeu de même forme (`textes-apporteur-2027.ts`).
 */
export const TEXTES_PRINCIPAUX = {
  surtitre: SURTITRE,
  h1: H1,
  hero: HERO,
  /** Ce qui suit le montant dans son étiquette lue à voix haute. */
  montantLu: "hors taxes sur chaque Journée IA payée, à titre indicatif",
  unOuDix: UN_OU_DIX,
  primes: PRIMES,
  profils: PROFILS,
  comment: COMMENT,
  pageWeb: PAGE_WEB,
  espace: ESPACE,
  commissions: COMMISSIONS,
  commencer: COMMENCER,
  faqTitre: FAQ_TITRE,
  appelFinal: APPEL_FINAL,
  dateMajIso: DATE_MAJ_ISO,
  dateMajLisible: DATE_MAJ_LISIBLE,
};

export type TextesCorpsApporteurs = typeof TEXTES_PRINCIPAUX;
