import { COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";

/**
 * Les dix rubriques de la charte des avis : SOURCE UNIQUE, partagée par la page actuelle et la page v2027
 * (mot pour mot, texte à valeur légale : code de la consommation, art. L111-7-2 et D111-17).
 */
export const RUBRIQUES: ReadonlyArray<{ titre: string; corps: ReadonlyArray<string> }> = [
  {
    titre: "Qui peut déposer un avis",
    corps: [
      "Les clients d'Axion-IA.com peuvent déposer un avis sur la prestation qu'ils ont vécue : Journée IA, formation, audit, mise en place de l'IA, accompagnement 1-à-1, site web augmenté par l'IA.",
      "Certains clients reçoivent d'abord une invitation par e-mail après leur prestation. Les collaborateurs d'Axion-IA.com peuvent aussi donner leur avis, sur invitation seulement. Leurs avis sont séparés de ceux des clients et portent une mention claire.",
    ],
  },
  {
    titre: "Comment chaque avis est contrôlé",
    corps: [
      "Chaque avis est relu à la main par le fondateur avant publication. Nous vérifions que l'avis vient bien d'une personne réelle, qu'il parle d'une expérience réelle avec Axion-IA.com, et qu'il ne contient ni propos illégaux ni données personnelles d'un tiers.",
      "Le badge « Expérience vérifiée » signifie que l'avis a été reçu grâce à une invitation envoyée après une prestation réelle. Un avis déposé sans invitation est publié sans ce badge.",
    ],
  },
  {
    titre: "Ce qui est publié",
    corps: [
      "Nous publions les avis positifs comme les avis négatifs. Une note basse n'est jamais une raison de refuser un avis.",
      "Chaque avis est affiché avec le prénom et l'initiale de son auteur, sa note, la prestation concernée, la date de l'expérience (mois et année) et la date de publication. L'entreprise de l'auteur n'apparaît que s'il l'a choisi.",
    ],
  },
  {
    titre: "Dans quel ordre les avis sont affichés",
    corps: [
      "Dans l'ordre chronologique : du plus récent au plus ancien, par date de publication. Nous ne trions jamais les avis par note et nous ne mettons aucun avis en avant.",
    ],
  },
  {
    titre: "Combien de temps nous mettons à publier",
    corps: [
      "Nous publions ou refusons un avis dans un délai de 15 jours ouvrés après sa réception.",
      "Un avis publié reste affiché 5 ans après la date de l'expérience, puis il est archivé. Un avis qui n'a pas été publié est supprimé au bout de 12 mois.",
    ],
  },
  {
    titre: "Pourquoi un avis peut être refusé",
    corps: [
      "Un avis est refusé s'il semble faux ou écrit par quelqu'un qui n'a pas vécu la prestation, s'il contient des propos illégaux, injurieux ou des données personnelles d'un tiers, s'il n'a aucun lien avec Axion-IA.com, ou s'il est en double.",
      "Quand un avis est refusé, nous écrivons à son auteur pour lui en donner la raison.",
    ],
  },
  {
    titre: "Aucune contrepartie",
    corps: [
      "Nous ne donnons ni remise, ni cadeau, ni avantage en échange d'un avis, et nous n'en demandons pas un en particulier : un client est libre de dire ce qu'il pense. Quand nous invitons un client à donner son avis, l'invitation est la même quelle que soit la satisfaction attendue.",
    ],
  },
  {
    titre: "Notre réponse",
    corps: [
      "Axion-IA.com peut répondre publiquement à un avis. Sa réponse est affichée sous l'avis, clairement identifiée. L'auteur ne peut pas être contraint à modifier son avis.",
    ],
  },
  {
    titre: "Modifier ou retirer son avis",
    corps: [
      `Vous pouvez demander à tout moment de modifier ou de retirer votre avis en écrivant à ${COORDONNEES_PUBLIQUES.contactEmail}. Nous répondons rapidement et nous traitons votre demande sans condition.`,
    ],
  },
  {
    titre: "Les avis de nos collaborateurs",
    corps: [
      "Les collaborateurs d'Axion-IA.com travaillent à leur compte et sont rémunérés à la commission. Leurs avis sont publiés séparément de ceux des clients, avec cette mention, sans note moyenne.",
    ],
  },
];
