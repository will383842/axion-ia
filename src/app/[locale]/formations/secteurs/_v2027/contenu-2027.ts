/**
 * Textes de la liste « Formations IA par secteur » v2027.
 * Source : maquette `51-pages-isolees-2/maquette-formations-secteurs.html` (dépôt des plans, 19/12/2026).
 * Aucun prix, aucune durée de formation (décision du 16/12, comme le hub), aucun délai chiffré.
 * Les nombres de formations viennent du catalogue (`catalog-v2`), jamais écrits en dur.
 */
import { EFFECTIF_MAX, EFFECTIF_MIN } from "@/content/formations/effectif";
import type { ConfigListe } from "../../metiers/_v2027/config-liste";
import { DATE_MAJ_LISTES_ISO, DATE_MAJ_LISTES_LISIBLE } from "../../metiers/_v2027/contenu-2027";

export const CONFIG_SECTEURS: ConfigListe = {
  cle: "formations-secteurs",
  chemin: "/formations/secteurs",
  categorie: "secteur",
  depuis: "formations-secteurs",
  nomFil: "Par secteur",
  nomJsonLd: "Formations IA par secteur",
  h1: {
    avant: "Formation IA par secteur\u00a0: ",
    accent: "vos dossiers",
    apres: " traités plus vite",
  },
  h1Texte: "Formation IA par secteur : vos dossiers traités plus vite",
  chip: (n) => `${n} secteurs · par groupe, sur devis`,
  appui: "Votre secteur, ses documents, ses contraintes : la même équipe produit plus.",
  enBref: (n) =>
    `Chaque secteur a ses propres documents et ses propres contraintes, et la formation IA d’Axion-IA.com part d’eux : ${n} secteurs, de la santé au BTP, de l’industrie à la banque. Pour un groupe de ${EFFECTIF_MIN} à ${EFFECTIF_MAX} personnes. Le prix est établi sur devis.`,
  puces: [
    { icone: "equipe", libelle: `${EFFECTIF_MIN} à ${EFFECTIF_MAX} personnes` },
    { icone: "dossiers", libelle: "Sur vos dossiers" },
  ],
  titreListe: { avant: "Quel est votre ", accent: "secteur", apres: " ?" },
  cartes: {
    "ia-pour-la-sante": { nom: "Santé", appui: "Moins d’administratif", icone: "bouclier" },
    "ia-pour-le-btp": { nom: "BTP", appui: "Le suivi de chantier", icone: "casque" },
    "ia-pour-l-immobilier": {
      nom: "Immobilier",
      appui: "Des annonces plus vite",
      icone: "contrat",
    },
    "ia-pour-le-commerce": { nom: "Commerce", appui: "Fiches produits et avis", icone: "panier" },
    "ia-pour-l-hotellerie-restauration": {
      nom: "Hôtellerie-restauration",
      appui: "Répondre à chaque client",
      icone: "cloche",
    },
    "ia-pour-l-industrie": { nom: "Industrie", appui: "Un pilotage plus net", icone: "eclair" },
    "ia-pour-le-transport-logistique": {
      nom: "Transport et logistique",
      appui: "Des tournées mieux préparées",
      icone: "camion",
    },
    "ia-pour-la-banque-assurance": {
      nom: "Banque et assurance",
      appui: "Chaque dossier plus vite",
      icone: "euro",
    },
  },
  croise: { href: "/fr/formations/metiers", libelle: "Voir les formations par métier" },
  titreBlocs: { avant: "Les règles de votre ", accent: "secteur", apres: ", dans le programme" },
  blocs: [
    {
      icone: "bouclier",
      titre: "Ce qu’on soumet à l’IA",
      texte: "Et ce qu’on ne lui soumet jamais.",
    },
    {
      icone: "dossiers",
      titre: "Vos propres documents",
      texte: "Les ateliers partent de vos dossiers.",
    },
    {
      icone: "agenda",
      titre: "Secteur absent ?",
      texte: "",
      lien: { href: "/fr/appel", libelle: "Un échange", suite: " trouve la bonne formation." },
    },
  ],
  titreFaq: { avant: "Avant de ", accent: "choisir" },
  faq: [
    {
      q: "Formation par secteur ou par métier : quelle différence ?",
      r: "La formation par secteur couvre l’activité d’une entreprise de votre secteur (santé, BTP, industrie…) avec ses contraintes propres. La formation par métier cible une fonction précise (RH, finance…), quel que soit le secteur.",
    },
    {
      q: "Les règles de notre secteur sont-elles prises en compte ?",
      r: "Oui, c’est le cœur de ces formations : secret médical et RGPD pour la santé, confidentialité des données financières, règles du bâtiment. Chaque programme dit ce qu’on soumet à l’IA et ce qu’on ne lui soumet jamais.",
    },
    {
      q: "Combien coûte une formation par secteur ?",
      r: `Le prix est établi sur devis, par groupe de ${EFFECTIF_MIN} à ${EFFECTIF_MAX} participants, jamais par personne. Il dépend du secteur et du format, sur site ou à distance. Le devis écrit vous est remis avant tout engagement.`,
    },
    {
      q: "Notre secteur n’est pas dans la liste : que faire ?",
      r: "Réservez un appel. Selon votre activité, une formation par métier ou une offre générale couvre très bien le besoin, et nous construisons aussi des programmes sur mesure.",
    },
  ],
  fin: {
    titre: { avant: "Votre secteur, sur ses ", accent: "propres dossiers", apres: "." },
    appui: "Un échange, en visio ou par téléphone, gratuit et sans engagement.",
  },
  titreMeta: "Formation IA par secteur : santé, BTP… · Axion-IA.com",
  description: (n) =>
    `${n} formations IA par secteur, de la santé au BTP, du commerce à la banque. Vos équipes repartent avec des usages concrets. Sur devis, par groupe.`,
  dateIso: DATE_MAJ_LISTES_ISO,
  dateLisible: DATE_MAJ_LISTES_LISIBLE,
};
