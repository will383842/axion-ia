/**
 * Textes de la liste « Formations IA par métier » v2027.
 * Source : maquette `51-pages-isolees-2/maquette-formations-metiers.html` (dépôt des plans, 19/12/2026).
 * Aucun prix, aucune durée de formation (décision du 16/12, comme le hub), aucun délai chiffré.
 * Les nombres de formations viennent du catalogue (`catalog-v2`), jamais écrits en dur.
 */
import { EFFECTIF_MAX, EFFECTIF_MIN } from "@/content/formations/effectif";
import type { ConfigListe } from "./config-liste";

export const DATE_MAJ_LISTES_ISO = "2026-12-19";
export const DATE_MAJ_LISTES_LISIBLE = "19 décembre 2026";

export const CONFIG_METIERS: ConfigListe = {
  cle: "formations-metiers",
  chemin: "/formations/metiers",
  categorie: "metier",
  depuis: "formations-metiers",
  nomFil: "Par métier",
  nomJsonLd: "Formations IA par métier",
  h1: { avant: "Formation IA par métier : ", accent: "des équipes", apres: " plus productives" },
  h1Texte: "Formation IA par métier : des équipes plus productives",
  chip: (n) => `${n} métiers · par groupe, sur devis`,
  appui: "Chaque fonction gagne du temps sur ses propres tâches.",
  enBref: (n) =>
    `Chaque fonction a ses propres tâches, et la formation IA d’Axion-IA.com part d’elles : ${n} métiers, de la RH à l’IT. Pour un groupe de ${EFFECTIF_MIN} à ${EFFECTIF_MAX} personnes, sur site ou à distance. Le prix est établi sur devis.`,
  puces: [
    { icone: "equipe", libelle: `${EFFECTIF_MIN} à ${EFFECTIF_MAX} personnes` },
    { icone: "dossiers", libelle: "Sur vos dossiers" },
  ],
  titreListe: { avant: "Quelle fonction ", accent: "former", apres: " ?" },
  cartes: {
    "ia-pour-les-rh": { nom: "RH", appui: "Moins de tâches répétitives", icone: "equipe" },
    "ia-pour-le-marketing": {
      nom: "Marketing",
      appui: "Des contenus plus vite",
      icone: "megaphone",
    },
    "ia-pour-les-commerciaux": { nom: "Commerciaux", appui: "Relancer mieux", icone: "poignee" },
    "ia-pour-la-finance": { nom: "Finance", appui: "Des rapports plus vite", icone: "calcul" },
    "ia-pour-le-juridique": {
      nom: "Juridique",
      appui: "Des dossiers plus rapides",
      icone: "contrat",
    },
    "ia-pour-la-production": { nom: "Production", appui: "Moins de paperasse", icone: "casque" },
    "ia-pour-les-achats": { nom: "Achats", appui: "Acheter mieux, plus vite", icone: "panier" },
    "ia-pour-la-relation-client": {
      nom: "Relation client",
      appui: "Répondre plus vite",
      icone: "casque-audio",
    },
    "ia-pour-l-it": { nom: "IT", appui: "Livrer plus vite", icone: "ecran" },
  },
  croise: { href: "/fr/formations/secteurs", libelle: "Voir les formations par secteur" },
  titreBlocs: { avant: "Comment ", accent: "choisir", apres: " ?" },
  blocs: [
    {
      icone: "equipe",
      titre: "Une seule fonction",
      texte: "La formation de ce métier, sur ses tâches.",
    },
    {
      icone: "echange",
      titre: "Plusieurs services",
      texte: "",
      lien: {
        href: "/fr/formations/ia-pour-les-equipes",
        libelle: "IA pour les équipes",
        suite: ", des cas communs à tous.",
      },
    },
    {
      icone: "agenda",
      titre: "Pas sûr",
      texte: "",
      lien: { href: "/fr/appel", libelle: "Un échange", suite: " aide à choisir." },
    },
  ],
  titreFaq: { avant: "Avant de ", accent: "choisir" },
  faq: [
    {
      q: "Formation métier ou offre générale : comment choisir ?",
      r: "Si l’équipe à former appartient à une même fonction (RH, commerciaux, finance…), la formation métier va plus loin : chaque atelier porte sur les tâches de la fonction. Pour un groupe de plusieurs services ou une première découverte, « IA pour les équipes » convient mieux.",
    },
    {
      q: "Peut-on mélanger plusieurs métiers dans un même groupe ?",
      r: "C’est possible, mais on le déconseille : la valeur de ces formations vient des cas d’usage propres à chaque fonction. Pour un groupe de plusieurs métiers, l’offre générale « IA pour les équipes » reprend la même méthode avec des cas communs à tous.",
    },
    {
      q: "Combien coûte une formation par métier ?",
      r: `Le prix est établi sur devis, par groupe de ${EFFECTIF_MIN} à ${EFFECTIF_MAX} participants, jamais par personne. Il dépend du métier et du format, sur site ou à distance. Le devis écrit vous est remis avant tout engagement.`,
    },
    {
      q: "Le programme est-il adapté à notre entreprise ?",
      r: "Oui. Le programme cadre est celui du métier, mais les ateliers travaillent sur les documents et les cas réels apportés par vos participants, préparés avec vous en amont.",
    },
  ],
  fin: {
    titre: { avant: "Votre équipe, sur ses ", accent: "vraies tâches", apres: "." },
    appui: "Un échange, en visio ou par téléphone, gratuit et sans engagement.",
  },
  titreMeta: "Formation IA par métier, sur vos tâches · Axion-IA.com",
  description: (n) =>
    `${n} formations IA par métier : RH, marketing, commerciaux, finance, juridique, production, achats, relation client, IT. Cas concrets, par groupe, sur devis.`,
  dateIso: DATE_MAJ_LISTES_ISO,
  dateLisible: DATE_MAJ_LISTES_LISIBLE,
};
