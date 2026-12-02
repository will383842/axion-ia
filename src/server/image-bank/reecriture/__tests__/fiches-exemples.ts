// Jeux d'essai : les exemples « après » du plan G9-11 §9, complétés.

import type { ContexteFiche, FicheReecrite } from "../controles-fiche";

export const FICHE_AUDIT: FicheReecrite = {
  title: "Audit IA : savoir où votre entreprise perd du temps",
  alt: "Bannière Axion-IA listant les livrables d'un audit IA, de l'analyse des tâches au plan d'action",
  caption: "Ce que l'audit vous remet, résumé sur une seule bannière.",
  description:
    "Vous dirigez une PME et vos journées filent entre devis, relances et tableaux à remplir ? Cette bannière résume ce que vous remet l'audit : les tâches qui pèsent sur votre équipe, les pistes où l'IA peut l'alléger, un plan d'action dans l'ordre et une estimation de ce que chaque piste peut vous faire gagner, calculée sur votre entreprise. Pour commencer simplement : la Journée IA, l'audit le matin dans vos locaux, la formation de vos équipes l'après-midi.",
  aiSummary:
    "L'audit IA d'Axion-IA passe en revue la façon dont votre équipe travaille, repère les tâches qui prennent trop de temps et vous dit par où commencer.",
  metaTitle: "Audit IA : par où commencer dans votre PME",
  metaDescription:
    "Où votre PME perd-elle du temps ? L'audit IA d'Axion-IA repère les tâches qui pèsent sur votre équipe et vous dit par où commencer. Parlons-en.",
  ogTitle: "Audit IA : où part le temps de votre équipe",
  ogDescription: "Les tâches qui pèsent sur votre équipe et l'ordre dans lequel s'en occuper.",
  embedTitle: "Ce que vous remet un audit IA",
  keywordsPrimary: "audit IA PME",
  keywordsSecondary: ["tâches qui prennent du temps", "plan d'action"],
  faq: [
    {
      question: "Que me remet-on après un audit IA ?",
      reponse:
        "Les tâches qui pèsent sur votre équipe, des pistes et un plan d'action dans l'ordre.",
    },
    {
      question: "Faut-il déjà utiliser l'IA ?",
      reponse:
        "Non. L'audit part de votre façon de travailler aujourd'hui, même si personne n'a encore essayé.",
    },
  ],
  liens: ["/fr/audit", "/fr/journee-ia"],
  angle: {
    profil: "PME",
    situation: "journées prises par les relances",
    secteur: "BTP",
    processus: ["devis-relances"],
    offre: "audit",
  },
};

export const FICHE_DESORDRE: FicheReecrite = {
  title: "Du désordre au quotidien à des décisions plus claires",
  alt: "Schéma : documents en désordre et points d'interrogation, une loupe au centre, quatre flèches orange vers la droite",
  caption: "Du papier qui s'empile jusqu'aux priorités, en passant par la loupe.",
  description:
    "Vous êtes artisan et vous avez l'impression de courir après les papiers ? Ce schéma résume le chemin : à gauche, le désordre du quotidien ; au centre, la loupe de l'audit ; à droite, quatre directions : mieux travailler, gagner du temps, réduire certains frais, décider plus sereinement. Rien n'est promis à l'avance : l'audit regarde votre entreprise telle qu'elle est et vous dit par où commencer. Écrivez-nous pour en parler.",
  aiSummary:
    "L'audit IA d'Axion-IA aide le dirigeant à remettre de l'ordre : il repère ce qui fait perdre du temps et de l'argent, puis classe les pistes par priorité.",
  metaTitle: "Remettre de l'ordre avant de choisir un outil",
  metaDescription:
    "Papiers qui s'empilent, priorités floues ? Ce schéma montre comment un audit remet de l'ordre et vous aide à choisir par quoi commencer. Écrivez-nous.",
  ogTitle: "Remettre de l'ordre dans son quotidien",
  ogDescription: "Un schéma simple pour passer du désordre à des priorités claires.",
  embedTitle: "Du désordre aux priorités",
  keywordsPrimary: "mettre de l'ordre artisan",
  keywordsSecondary: ["paperasse", "priorités"],
  faq: [
    {
      question: "Dois-je ranger mes dossiers avant de vous appeler ?",
      reponse: "Non. Nous partons de votre quotidien tel qu'il est.",
    },
    {
      question: "Qui doit être là le jour de l'audit ?",
      reponse: "Vous, et les personnes qui connaissent le travail de chaque jour.",
    },
  ],
  liens: ["/fr/audit", "/fr/contact"],
  angle: {
    profil: "TPE",
    situation: "paperasse qui déborde",
    secteur: "artisan",
    processus: ["paperasse-facturation"],
    offre: "audit",
  },
};

export const CONTEXTE_AUDIT: ContexteFiche = {
  slug: "axion-ia-audit-ia-analyse-processus-entreprise-consultant-banniere",
  module: "audits",
  villeSlug: null,
  interditsGalerie: () => /interdit-factice/i,
};
