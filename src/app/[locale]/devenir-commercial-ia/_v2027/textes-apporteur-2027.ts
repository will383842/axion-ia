/**
 * Textes de `/apporteur-affaires` (annexe `facebook`), indexable comme la page principale : même mise en page, autre
 * angle. La personne connaît des dirigeants et découvre l'activité : sa première présentation, puis ce qu'Axion-IA.com
 * prend en charge. L'angle complet (commissions, espace, statut) reste à `/devenir-commercial-ia`.
 * Faits repris de `contenu-2027.ts`, `tunnel-facebook.ts` et `features/pages-apporteurs/contenus`. Aucun montant tapé.
 * Essai `deux-entrees-2027.spec.tsx` : les deux pages ne doivent pas se répéter.
 */
import {
  JOURNEES_CARTE_DIX,
  commissionPourJournees,
} from "@/components/recrutement/landings/chiffres";

import {
  COMMISSION,
  COMMISSION_VISIBLE,
  PROFILS,
  UN_OU_DIX,
  type TextesCorpsApporteurs,
} from "./contenu-2027";

/** Mention indicative des cartes : la même que sur la page principale. */
const MENTION = UN_OU_DIX.cartes[0]!.mention;

export const TEXTES_APPORTEUR: TextesCorpsApporteurs = {
  surtitre: "Apporteur d’affaires indépendant, pas un poste de commercial",
  h1: { avant: "Apporteur d’affaires\u00a0: présentez ", accent: "un dirigeant" },
  hero: {
    court: "Si l’entreprise paie sa Journée IA, à titre indicatif.",
    long: "Voici la commission, à titre indicatif et selon votre contrat, quand l’entreprise que vous avez présentée commande une Journée IA et paie toute la facture.",
    sansMontant:
      "Une commission quand l’entreprise présentée paie sa Journée IA, selon votre contrat.",
    prudence: "Si l’entreprise ne paie pas de Journée IA, rien ne vous est dû.",
    secondaire: "Voir les premiers pas",
  },
  montantLu: "hors taxes pour une Journée IA réglée par l’entreprise, à titre indicatif",
  unOuDix: {
    titre: { avant: "Votre ", accent: "première", apres: " mise en relation" },
    cartes: [
      {
        id: "un",
        titre: "Pour commencer, une seule personne",
        montant: COMMISSION_VISIBLE ? COMMISSION : null,
        condition: COMMISSION_VISIBLE
          ? "si son entreprise règle sa Journée IA"
          : "Une commission si son entreprise règle sa Journée IA",
        mention: MENTION,
      },
      {
        id: "dix",
        titre: "Plus tard, pourquoi pas dix\u00a0?",
        montant: COMMISSION_VISIBLE ? commissionPourJournees(JOURNEES_CARTE_DIX) : null,
        condition: COMMISSION_VISIBLE
          ? "lorsque dix Journées IA sont réglées par les entreprises présentées"
          : "Une commission à chacune des dix Journées IA réglées par les entreprises présentées",
        mention: MENTION,
      },
    ],
    miseEnService: {
      titre: "Et si l’entreprise va plus loin\u00a0?",
      condition: "des frais de mise en service hors taxes, lorsque l’entreprise les a réglés",
    },
    regle: "Donner un nom ne déclenche rien\u00a0: seule une facture réglée compte.",
    rythme: {
      avant: "Essayez avec ",
      fort: "une personne",
      apres: ". Vous verrez ensuite si vous continuez.",
    },
  },
  primes: {
    titre: { avant: "En plus, des ", accent: "challenges" },
    court: "Ils changent d’un mois à l’autre.",
    long: "Au-delà de la commission, des primes et des challenges existent. Leur contenu change d’un mois à l’autre.",
    cartes: [
      {
        id: "mois",
        titre: "Le rythme",
        gros: "Mensuel",
        texte: "un nouveau programme chaque mois",
      },
      {
        id: "espace",
        titre: "Où les lire",
        gros: "En ligne",
        texte: "sur votre accès personnel, règlement compris",
      },
      {
        id: "regle",
        titre: "À retenir",
        gros: "Facture\u00a0réglée",
        texte: "seules comptent les Journées IA que vous avez apportées et que le client a payées",
      },
    ],
    regle: "Présentée par vous, réglée par elle",
    detail:
      "Pour une première fois, ne comptez pas dessus. Lisez d’abord le règlement du moment\u00a0: il dit quelles ventes comptent.",
    legende: "Les challenges, sur votre accès personnel",
  },
  profils: {
    titre: { avant: "D’où ", accent: "connaissez-vous", apres: " cette personne\u00a0?" },
    cartes: [
      {
        titre: "De votre quartier",
        texte:
          "La directrice de l’agence immobilière, le gérant de l’hôtel, la responsable d’un centre de formation.",
      },
      {
        titre: "De votre entourage",
        texte:
          "Un cousin chef d’entreprise, le président du club, une ancienne collègue devenue directrice.",
      },
      {
        titre: "De votre métier",
        texte: "Un client, un fournisseur, l’association ou la mairie avec qui vous échangez déjà.",
      },
    ],
    guide: PROFILS.guide,
    lien: "Vous hésitez\u00a0? Lire qui peut se lancer",
  },
  comment: {
    titre: { avant: "La première fois, ", accent: "pas à pas" },
    etapes: [
      {
        titre: "Parlez de son travail",
        texte:
          "Demandez ce qui l’occupe le plus dans son entreprise. Puis\u00a0: « Puis-je vous présenter à Axion-IA.com\u00a0?\u00a0»",
      },
      {
        titre: "Saisissez sa fiche",
        texte:
          "Après son accord\u00a0: SIRET de l’établissement, nom, fonction, moyen de joindre et date de votre échange.",
      },
      {
        titre: "Laissez faire l’équipe",
        texte:
          "Axion-IA.com écrit en citant votre nom, rencontre l’entreprise, fait le devis, anime la journée et envoie la facture.",
      },
      {
        titre: "Recevez votre commission",
        texte: "Elle vient par virement après le règlement complet, aux conditions signées.",
      },
    ],
  },
  pageWeb: {
    titre: { avant: "Quand les mots ", accent: "manquent" },
    court: "Montrez une page à votre prénom.",
    long: "Lors d’un premier essai, montrez la page qui porte votre prénom. Elle explique votre démarche, et la personne peut y laisser sa question.",
    legende: "À quoi ressemble cette page",
  },
  espace: {
    titre: { avant: "Après, vous ", accent: "regardez" },
    court: "Sans relancer personne.",
    long: "Une fois la fiche envoyée, son avancement s’affiche sur votre accès personnel. Vous n’avez personne à relancer.",
    legende: "L’écran d’arrivée de votre accès",
  },
  commissions: {
    titre: { avant: "Ce que rapporte une ", accent: "mise en relation" },
    libelle: "pour une Journée IA achetée et payée, à titre indicatif",
    regle:
      "Présenter ne suffit pas. L’entreprise doit commander, puis payer la totalité. Votre contrat fixe les conditions\u00a0: lisez-le avant de signer.",
  },
  commencer: {
    titre: { avant: "Avant de ", accent: "vous lancer" },
    items: ["Une entreprise à votre nom", "Un accord signé", "Une personne en tête"],
    statut:
      "Il faut un SIREN actif, avec l’apport d’affaires déclaré. Cette activité indépendante n’est pas un emploi\u00a0: personne ne fixe vos horaires ni votre nombre de présentations. Aucun droit d’entrée, aucune exclusivité, aucun CV demandé. Vos déplacements et votre téléphone restent à votre charge.",
  },
  faqTitre: "Avant une première présentation",
  appelFinal: { titre: { avant: "Un nom vous ", accent: "vient", apres: "\u00a0?" } },
  dateMajIso: "2026-12-30",
  dateMajLisible: "30 décembre 2026",
};
