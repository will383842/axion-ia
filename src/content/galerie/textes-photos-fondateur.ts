/**
 * Textes UNIQUES des fiches galerie des photos du fondateur (décision du propriétaire, 22/12/2026) :
 * titre, meta description, alt, légende et court texte visible, écrits en regardant chaque image.
 * Rien d'inventé : ni lieu, ni client, ni événement ; les scènes sont des mises en situation.
 *
 * Lus À L'AFFICHAGE par `avecTextesFondateur` (page `/galerie/[slug]`) : rien n'est écrit en base.
 * Les textes de la base restent la source pour toute fiche absente de cette table.
 * Les 7 fiches `williams-jullin-*` (droits réservés) dont les fichiers ne sont pas dans le dépôt
 * ne figurent pas ici : leurs slugs et leurs images vivent en base (voir la description de la PR).
 */

export interface TextesPhotoFondateur {
  title: string;
  metaTitle: string;
  metaDescription: string;
  ogDescription: string;
  alt: string;
  caption: string;
  description: string;
}

const P = "axion-ia-williams-jullin-";

export const TEXTES_PHOTOS_FONDATEUR: Readonly<Record<string, TextesPhotoFondateur>> = {
  [`${P}discussion-atelier-bureau`]: {
    title: "Williams Jullin échange dans un atelier lumineux",
    metaTitle: "Williams Jullin, fondateur, échange dans un atelier · Axion-IA.com",
    metaDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, veste beige et T-shirt blanc, explique de la main dans un atelier aux grandes baies vitrées, près d'un plan de travail en bois.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en veste beige, échange avec un interlocuteur dans un atelier lumineux.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en veste beige sur un T-shirt blanc, la main levée pour expliquer, dans un atelier aux baies vitrées",
    caption:
      "Mise en situation : Williams Jullin, fondateur d'Axion-IA.com, explique de vive voix dans un atelier.",
    description:
      "Williams Jullin, fondateur d'Axion-IA.com, porte une veste beige sur un T-shirt blanc. Une main sur la hanche, l'autre ouverte, il explique à un interlocuteur de dos. Derrière lui, des baies vitrées et un plan de travail en bois. Cette image illustre la façon de travailler d'Axion-IA.com : parler du métier sur place, avant tout outil.",
  },
  [`${P}echange-atelier-ceramique`]: {
    title: "Williams Jullin dans un atelier de céramique",
    metaTitle: "Williams Jullin, fondateur, dans un atelier de céramique · Axion-IA.com",
    metaDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, assis sur un tabouret, une tasse en grès à la main, regarde un échantillon de céramique émaillée dans un atelier.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, échange autour d'un échantillon de céramique émaillée dans un atelier.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en pull clair sur un tabouret en bois, une tasse à la main, devant une étagère de céramiques",
    caption:
      "Mise en situation : Williams Jullin, fondateur d'Axion-IA.com, écoute une artisane présenter un échantillon émaillé.",
    description:
      "Williams Jullin, fondateur d'Axion-IA.com, est assis sur un tabouret en bois, en pull clair et jean, une tasse en grès à la main. Face à lui, une personne en tablier montre un carreau de céramique émaillée. Au fond, des étagères de bols et de pots. La scène montre l'écoute du métier, point de départ d'un accompagnement Axion-IA.com.",
  },
  [`${P}journee-ia-sante`]: {
    title: "Journée IA en santé : visuel de présentation",
    metaTitle: "Journée IA en santé, avec Williams Jullin · Axion-IA.com",
    metaDescription:
      "Visuel « Journée IA en santé » d'Axion-IA.com : Williams Jullin, fondateur, anime une réunion autour d'un écran sur l'audit, les cas d'usage et la formation des équipes.",
    ogDescription:
      "Journée IA en santé : audit, cas d'usage et formation des équipes, animée par Williams Jullin, fondateur d'Axion-IA.com.",
    alt: "Visuel « Journée IA en santé » : Williams Jullin, fondateur d'Axion-IA.com, en costume sombre, anime une réunion devant un écran et un tableau de papier",
    caption:
      "Mise en situation : une journée IA en santé animée par Williams Jullin, fondateur d'Axion-IA.com.",
    description:
      "Ce visuel présente une journée IA en santé : audit et besoins, cas d'usage prioritaires, formation des équipes et plan de déploiement, listés sur le tableau de papier. Williams Jullin, fondateur d'Axion-IA.com, anime la réunion devant un écran qui évoque l'organisation, le traitement des documents, le parcours patient et la qualité des soins. Autour de la table, des professionnels en blouse.",
  },
  [`${P}plans-atelier-menuiserie`]: {
    title: "Williams Jullin étudie des plans dans un atelier de menuiserie",
    metaTitle: "Williams Jullin, fondateur, lit des plans en menuiserie · Axion-IA.com",
    metaDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, penché sur des plans, crayon en main, près d'un mètre ruban, dans un atelier de menuiserie.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, étudie des plans dans un atelier de menuiserie.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en pull bleu, penché sur des plans posés sur un établi, un crayon à la main, dans un atelier de menuiserie",
    caption:
      "Mise en situation : Williams Jullin, fondateur d'Axion-IA.com, lit des plans dans un atelier de menuiserie.",
    description:
      "Williams Jullin, fondateur d'Axion-IA.com, porte un pull bleu. Penché sur un établi, il suit du crayon un plan déroulé, à côté d'un mètre ruban orange et d'un outil. Derrière lui, des planches et une fenêtre sur le jardin. Le visuel illustre l'attention portée aux gestes et aux documents réels d'un métier.",
  },
  [`${P}presentation-ia-controle-qualite-industrie`]: {
    title: "Williams Jullin présente l'IA et le contrôle qualité en atelier industriel",
    metaTitle: "Williams Jullin présente l'IA et le contrôle qualité · Axion-IA.com",
    metaDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, présente devant des équipes en tenue de travail un exemple d'IA appliquée au contrôle qualité d'une PME industrielle.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, présente un exemple d'IA pour le contrôle qualité d'une PME industrielle.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en blazer sombre, montre un écran « L'IA au service de notre PME industrielle » à des équipes en tenue de travail",
    caption:
      "Mise en situation : Williams Jullin, fondateur d'Axion-IA.com, présente l'IA appliquée au contrôle qualité.",
    description:
      "Dans un atelier industriel, Williams Jullin, fondateur d'Axion-IA.com, en blazer sombre sur chemise bleu clair, désigne un écran intitulé « L'IA au service de notre PME industrielle ». Il y montre l'exemple du contrôle qualité : données de l'atelier, analyse et détection, actions automatiques, puis moins d'erreurs et des réponses plus rapides. Des équipes en tenue de travail l'écoutent.",
  },
  [`${P}reunion-dirigeant`]: {
    title: "Williams Jullin en rendez-vous avec un dirigeant",
    metaTitle: "Williams Jullin, fondateur, en rendez-vous dirigeant · Axion-IA.com",
    metaDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en blazer sombre et chemise à motifs, explique en gestes autour d'une table, une tasse et une tablette devant lui.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en rendez-vous avec un dirigeant autour d'une table.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en blazer sombre et chemise bleu clair, les deux mains ouvertes, assis à une table avec une tasse et une tablette",
    caption:
      "Mise en situation : Williams Jullin, fondateur d'Axion-IA.com, en rendez-vous avec un dirigeant.",
    description:
      "Williams Jullin, fondateur d'Axion-IA.com, est assis à une table de réunion, en blazer sombre et chemise bleu clair. Les deux mains ouvertes, il explique sa démarche. Devant lui, une tasse blanche, une tablette et un ordinateur portable. Le visuel illustre le premier échange : comprendre la situation du dirigeant avant de proposer quoi que ce soit.",
  },
  [`${P}visite-atelier-industriel-tablette`]: {
    title: "Williams Jullin en visite d'atelier industriel, tablette en main",
    metaTitle: "Williams Jullin, fondateur, en visite d'atelier industriel · Axion-IA.com",
    metaDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, chemise bleu clair, tablette à la main, désigne un point d'un atelier industriel lors d'une visite.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en visite d'un atelier industriel, tablette à la main.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en chemise bleu clair, une tablette dans une main, l'autre bras tendu, dans un atelier industriel",
    caption:
      "Mise en situation : Williams Jullin, fondateur d'Axion-IA.com, en visite d'un atelier industriel.",
    description:
      "Williams Jullin, fondateur d'Axion-IA.com, parcourt un atelier industriel en chemise bleu clair et jean. Il tient une tablette et tend le bras pour désigner un poste, tandis qu'un interlocuteur marche à ses côtés. Au sol, un marquage jaune ; au fond, des machines. Le visuel illustre la visite sur place, qui précède tout audit.",
  },
};

export interface TextesAffichables {
  slug: string;
  title: string;
  alt: string;
  caption: string | null;
  description: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
}

/** Remplace les textes d'une fiche connue de la table ; toute autre fiche passe telle quelle. */
export function avecTextesFondateur<T extends TextesAffichables>(fiche: T | null | undefined): T {
  if (!fiche) return fiche as T;
  const t = TEXTES_PHOTOS_FONDATEUR[fiche.slug];
  if (!t) return fiche;
  return {
    ...fiche,
    title: t.title,
    metaTitle: t.metaTitle,
    ogTitle: t.metaTitle,
    metaDescription: t.metaDescription,
    ogDescription: t.ogDescription,
    alt: t.alt,
    caption: t.caption,
    description: t.description,
  };
}
