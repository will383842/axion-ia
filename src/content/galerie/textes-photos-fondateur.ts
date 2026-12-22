/**
 * Textes UNIQUES des fiches galerie des photos du fondateur (décision du propriétaire, 22/12/2026) :
 * titre, meta description, alt, légende et court texte visible, écrits en regardant chaque image.
 * Rien d'inventé : ni lieu, ni client, ni événement ; les scènes sont des mises en situation.
 *
 * Lus À L'AFFICHAGE par `avecTextesFondateur` (page `/galerie/[slug]`) : rien n'est écrit en base.
 * Les textes de la base restent la source pour toute fiche absente de cette table.
 * La première phrase de `description` ouvre la page, la suite se lit plus bas sous « Le contexte » : la deuxième phrase
 * nomme donc son sujet, jamais « Il… » ou « Devant lui… » (test).
 * Les 7 fiches `williams-jullin-*` vivent en base : leurs vignettes viennent de la banque.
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
    metaTitle: "Williams Jullin échange dans un atelier · Axion-IA.com",
    metaDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en veste beige, explique de la main dans un atelier aux grandes baies vitrées, près d'un plan de travail en bois.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en veste beige, échange avec un interlocuteur dans un atelier lumineux.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en veste beige sur un T-shirt blanc, la main levée pour expliquer, dans un atelier aux baies vitrées",
    caption:
      "Mise en situation : Williams Jullin, fondateur d'Axion-IA.com, explique de vive voix dans un atelier.",
    description:
      "Williams Jullin, fondateur d'Axion-IA.com, porte une veste beige sur un T-shirt blanc. Williams Jullin explique, une main sur la hanche et l'autre ouverte, à un interlocuteur de dos. Derrière lui, des baies vitrées et un plan de travail en bois.",
  },
  [`${P}echange-atelier-ceramique`]: {
    title: "Williams Jullin dans un atelier de céramique",
    metaTitle: "Williams Jullin, atelier de céramique · Axion-IA.com",
    metaDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, assis sur un tabouret, une tasse en grès à la main, regarde un échantillon de céramique émaillée dans un atelier.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, échange autour d'un échantillon de céramique émaillée dans un atelier.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en pull clair sur un tabouret en bois, une tasse à la main, devant une étagère de céramiques",
    caption:
      "Mise en situation : Williams Jullin, fondateur d'Axion-IA.com, écoute une artisane présenter un échantillon émaillé.",
    description:
      "Williams Jullin, fondateur d'Axion-IA.com, est assis sur un tabouret en bois, en pull clair et jean, une tasse en grès à la main. Une artisane en tablier montre à Williams Jullin un carreau de céramique émaillée. Au fond, des étagères de bols et de pots.",
  },
  [`${P}journee-ia-sante`]: {
    title: "Journée IA en santé : visuel de présentation",
    metaTitle: "Journée IA en santé, avec Williams Jullin · Axion-IA.com",
    metaDescription:
      "Visuel « Journée IA en santé » d'Axion-IA.com : Williams Jullin, fondateur, anime une réunion sur l'audit, les cas d'usage et la formation des équipes.",
    ogDescription:
      "Journée IA en santé : audit, cas d'usage et formation des équipes, animée par Williams Jullin, fondateur d'Axion-IA.com.",
    alt: "Visuel « Journée IA en santé » : Williams Jullin, fondateur d'Axion-IA.com, en costume sombre, anime une réunion devant un écran et un tableau de papier",
    caption:
      "Mise en situation : une journée IA en santé animée par Williams Jullin, fondateur d'Axion-IA.com.",
    description:
      "Ce visuel présente une journée IA en santé : audit et besoins, cas d'usage prioritaires, formation des équipes et plan de déploiement, listés sur le tableau de papier. Williams Jullin, fondateur d'Axion-IA.com, anime la réunion devant un écran qui évoque l'organisation, le traitement des documents, le parcours patient et la qualité des soins. Autour de la table, des professionnels en blouse.",
  },
  [`${P}plans-atelier-menuiserie`]: {
    title: "Williams Jullin étudie des plans en menuiserie",
    metaTitle: "Williams Jullin lit des plans en atelier · Axion-IA.com",
    metaDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, penché sur des plans, crayon en main, près d'un mètre ruban, dans un atelier de menuiserie.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, étudie des plans dans un atelier de menuiserie.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en pull bleu, penché sur des plans posés sur un établi, un crayon à la main, dans un atelier de menuiserie",
    caption:
      "Mise en situation : Williams Jullin, fondateur d'Axion-IA.com, lit des plans dans un atelier de menuiserie.",
    description:
      "Williams Jullin, fondateur d'Axion-IA.com, porte un pull bleu. Penché sur un établi, Williams Jullin suit du crayon un plan déroulé, à côté d'un mètre ruban orange et d'un outil. Derrière lui, des planches et une fenêtre sur le jardin.",
  },
  [`${P}presentation-ia-controle-qualite-industrie`]: {
    title: "Williams Jullin présente l'IA et le contrôle qualité",
    metaTitle: "Williams Jullin : IA et contrôle qualité · Axion-IA.com",
    metaDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, présente à des équipes en tenue de travail un exemple d'IA pour le contrôle qualité d'une PME industrielle.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, présente un exemple d'IA pour le contrôle qualité d'une PME industrielle.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en blazer sombre, montre un écran « L'IA au service de notre PME industrielle » à des équipes en tenue de travail",
    caption:
      "Mise en situation : Williams Jullin, fondateur d'Axion-IA.com, présente l'IA appliquée au contrôle qualité.",
    description:
      "Dans un atelier industriel, Williams Jullin, fondateur d'Axion-IA.com, en blazer sombre sur chemise bleu clair, désigne un écran intitulé « L'IA au service de notre PME industrielle ». L'écran montre quatre étapes : données de l'atelier, analyse et détection, actions automatiques, résultats. Des équipes en tenue de travail l'écoutent.",
  },
  [`${P}reunion-dirigeant`]: {
    title: "Williams Jullin en rendez-vous avec un dirigeant",
    metaTitle: "Williams Jullin en rendez-vous dirigeant · Axion-IA.com",
    metaDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en blazer sombre et chemise à motifs, explique en gestes autour d'une table, une tasse et un porte-documents devant lui.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en rendez-vous avec un dirigeant autour d'une table.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en blazer sombre et chemise bleu clair, les deux mains ouvertes, assis à une table avec une tasse et un porte-documents fermé",
    caption:
      "Mise en situation : Williams Jullin, fondateur d'Axion-IA.com, en rendez-vous avec un dirigeant.",
    description:
      "Williams Jullin, fondateur d'Axion-IA.com, est assis à une table de réunion, en blazer sombre et chemise bleu clair. Williams Jullin parle, les deux mains ouvertes. Devant lui, une tasse blanche, un porte-documents fermé et un ordinateur portable.",
  },
  [`${P}visite-atelier-industriel-tablette`]: {
    title: "Williams Jullin en visite d'atelier, tablette en main",
    metaTitle: "Williams Jullin en visite d'atelier · Axion-IA.com",
    metaDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, chemise bleu clair, tablette à la main, désigne un point d'un atelier industriel lors d'une visite.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en visite d'un atelier industriel, tablette à la main.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en chemise bleu clair, une tablette dans une main, l'autre bras tendu, dans un atelier industriel",
    caption:
      "Mise en situation : Williams Jullin, fondateur d'Axion-IA.com, en visite d'un atelier industriel.",
    description:
      "Williams Jullin, fondateur d'Axion-IA.com, parcourt un atelier industriel en chemise bleu clair et jean. Williams Jullin tient une tablette et tend le bras pour désigner un poste, tandis qu'un interlocuteur marche à ses côtés. Au sol, un marquage jaune ; au fond, des machines.",
  },
  "williams-jullin-portrait-sur-une-terrasse": {
    title: "Williams Jullin sur une terrasse, chemise vert-de-gris",
    metaTitle: "Williams Jullin sur une terrasse, portrait · Axion-IA.com",
    metaDescription:
      "Portrait de face de Williams Jullin, fondateur d'Axion-IA.com, en chemise vert-de-gris, sur une terrasse en pierre claire devant un olivier.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, photographié de face sur une terrasse en pierre claire.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, de face en chemise vert-de-gris, sur une terrasse avec un olivier en pot",
    caption: "Williams Jullin, fondateur d'Axion-IA.com, de face sur une terrasse.",
    description:
      "Ce portrait montre Williams Jullin, fondateur d'Axion-IA.com, de face, cadré jusqu'aux cuisses. Williams Jullin porte une chemise vert-de-gris. Derrière lui, un olivier dans un grand pot, des murs de pierre claire et quelques marches, sous une lumière d'été.",
  },
  "williams-jullin-portrait-en-chemise-noire": {
    title: "Williams Jullin en chemise sombre devant des collines",
    metaTitle: "Williams Jullin en chemise sombre, portrait · Axion-IA.com",
    metaDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en chemise sombre au col ouvert, devant des lauriers roses en fleur et des collines au loin.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en chemise sombre devant des lauriers roses et des collines.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en chemise sombre au col ouvert, la tête légèrement inclinée, devant des fleurs roses et des collines",
    caption:
      "Williams Jullin, fondateur d'Axion-IA.com, devant des lauriers roses et des collines.",
    description:
      "Williams Jullin, fondateur d'Axion-IA.com, porte une chemise sombre au col ouvert et regarde l'objectif, la tête légèrement inclinée. À gauche, des lauriers roses ; au fond, des collines dans une brume claire ; à droite, un pilier de pierre.",
  },
  "williams-jullin-portrait-a-son-bureau": {
    title: "Williams Jullin assis à son bureau, les mains jointes",
    metaTitle: "Williams Jullin à son bureau, chemise blanche · Axion-IA.com",
    metaDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en chemise blanche, assis à un bureau, les mains jointes devant un ordinateur portable et un carnet.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en chemise blanche à son bureau, devant un ordinateur portable.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en chemise blanche, assis à un bureau, les mains jointes près d'un ordinateur portable et d'un carnet",
    caption: "Williams Jullin, fondateur d'Axion-IA.com, assis à son bureau.",
    description:
      "Williams Jullin, fondateur d'Axion-IA.com, est assis dans un fauteuil noir, en chemise blanche aux manches retroussées. Sur le bureau en bois : un ordinateur portable, un carnet et un stylo. Derrière lui, une fenêtre, une plante et une bibliothèque.",
  },
  "williams-jullin-portrait-pres-d-un-muret-de-pierre": {
    title: "Williams Jullin accoudé à un muret de pierre",
    metaTitle: "Williams Jullin près d'un muret de pierre · Axion-IA.com",
    metaDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en chemise bleu clair et pantalon beige, accoudé à un muret de pierre près d'un arbuste à fleurs blanches.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, accoudé à un muret de pierre dans un jardin.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en chemise bleu clair et pantalon beige, le coude posé sur un muret de pierre, une main dans la poche",
    caption: "Williams Jullin, fondateur d'Axion-IA.com, accoudé à un muret de pierre.",
    description:
      "Cadré à mi-jambes, Williams Jullin, fondateur d'Axion-IA.com, pose un coude sur un vieux muret et garde une main dans la poche. Williams Jullin porte une chemise bleu clair, une ceinture brune et un pantalon beige. Autour de lui, des fleurs blanches, des volets verts et un pot en terre cuite.",
  },
  "williams-jullin-portrait-au-bord-de-la-mer": {
    title: "Portrait de Williams Jullin en bord de mer",
    metaTitle: "Williams Jullin au bord de la mer, portrait · Axion-IA.com",
    metaDescription:
      "Portrait de Williams Jullin, fondateur d'Axion-IA.com, en chemise bleu ciel, au bord de la mer, sous des arbres, devant une côte rocheuse.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en chemise bleu ciel sur une côte boisée.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, de face en chemise bleu ciel, avec la mer et une côte boisée en arrière-plan",
    caption: "Williams Jullin, fondateur d'Axion-IA.com, sur une côte boisée au bord de la mer.",
    description:
      "Williams Jullin, fondateur d'Axion-IA.com, est photographié de face, en chemise bleu ciel. À gauche, la mer et des rochers ; au fond, une pointe couverte de végétation ; au-dessus de lui, le feuillage des arbres.",
  },
  "williams-jullin-entretien-en-etablissement-de-sante": {
    title: "Williams Jullin en entretien dans un établissement de santé",
    metaTitle: "Williams Jullin, entretien en milieu de santé · Axion-IA.com",
    metaDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en pull marine, explique d'un geste de la main, à une table avec un classeur ouvert, dans un couloir d'hôpital.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en discussion autour d'un classeur dans un établissement de santé.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en pull marine, la main ouverte, devant un classeur et un ordinateur, des soignantes à l'arrière-plan",
    caption:
      "Williams Jullin, fondateur d'Axion-IA.com, en entretien dans un établissement de santé.",
    description:
      "Assis à une table, Williams Jullin, fondateur d'Axion-IA.com, accompagne son propos d'un geste de la main. Devant Williams Jullin, un classeur ouvert sur des plannings en couleurs et un ordinateur portable. Au fond du couloir, des soignantes en blouse.",
  },
  "williams-jullin-reunion-de-travail-en-salle-de-reunion": {
    title: "Williams Jullin en réunion de travail autour d'une table",
    metaTitle: "Williams Jullin en réunion de travail · Axion-IA.com",
    metaDescription:
      "Photo prise à bout de bras par Williams Jullin, fondateur d'Axion-IA.com, en réunion : table en bois, ordinateur, carnet et écran au mur.",
    ogDescription:
      "Williams Jullin, fondateur d'Axion-IA.com, en réunion de travail dans une salle vitrée.",
    alt: "Williams Jullin, fondateur d'Axion-IA.com, en pull marine, se photographie en salle de réunion, un autre participant assis derrière lui",
    caption: "Williams Jullin, fondateur d'Axion-IA.com, pendant une réunion de travail.",
    description:
      "Williams Jullin, fondateur d'Axion-IA.com, prend la photo à bout de bras dans une salle de réunion vitrée. Sur la table en bois : un ordinateur portable, un carnet, un téléphone et un gobelet. Un autre participant est assis derrière lui, sous un écran qui affiche un schéma.",
  },
};

/** Lieu de chaque mise en situation, dit dans la FAQ de sa fiche. Les vraies photos n'y sont pas. */
const LIEUX_MISE_EN_SITUATION: Readonly<Record<string, string>> = {
  [`${P}echange-atelier-ceramique`]: "dans un atelier de céramique",
  [`${P}visite-atelier-industriel-tablette`]: "dans un atelier industriel",
  [`${P}discussion-atelier-bureau`]: "dans un atelier aux baies vitrées",
  [`${P}presentation-ia-controle-qualite-industrie`]: "dans une salle de présentation d'atelier",
  [`${P}reunion-dirigeant`]: "dans une salle de réunion",
  [`${P}plans-atelier-menuiserie`]: "dans un atelier de menuiserie",
  [`${P}journee-ia-sante`]: "dans une salle de réunion, avec des professionnels en blouse",
};

/**
 * Questions neutres d'une fiche où paraît le fondateur : elles remplacent celles de la base, qui parlent d'une
 * prestation et non de l'image. La question sur la réutilisation est ajoutée par `buildImageFaqItems`.
 */
export function faqFicheFondateur(slug: string): Array<{ question: string; reponse: string }> {
  const lieu = LIEUX_MISE_EN_SITUATION[slug];
  return [
    {
      question: "Qui est sur cette image ?",
      reponse: "Williams Jullin, fondateur d'Axion-IA.com.",
    },
    ...(slug.startsWith(P)
      ? [
          {
            question: "Est-ce une scène réelle ?",
            reponse: `Non. C'est une mise en situation.${lieu ? ` Elle se passe ${lieu}.` : ""}`,
          },
        ]
      : []),
  ];
}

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
export function avecTextesFondateur<T extends TextesAffichables>(fiche: T): T {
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

/** La même règle pour une liste d'images : une vignette porte le titre de sa fiche, jamais l'accroche de la base. */
export function visuelsAvecTextesFondateur<V extends { translations: TextesAffichables[] }>(
  visuels: ReadonlyArray<V>,
): V[] {
  return visuels.map((v) => ({ ...v, translations: v.translations.map(avecTextesFondateur) }));
}
