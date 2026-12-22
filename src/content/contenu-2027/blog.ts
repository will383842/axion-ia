/**
 * Surcouche `contenu-2027` de la famille Blog (décision PC-D14, option b).
 *
 * Les textes partagés du blog (descriptions de rubrique, FAQ des hubs, libellés) restent INCHANGÉS dans leur
 * source : l'ancienne version des pages les lit toujours telle quelle. Seul le NOUVEAU corps lit cette surcouche,
 * par identifiant de rubrique. Les titres et le texte des articles ne sont jamais touchés (générateur de contenus :
 * le nouveau corps les affiche tels que le chargeur les rend).
 *
 * Registre : aucun prix, aucune durée, jamais « PME et TPE », jamais de financement (OPCO, CPF) dans la FAQ du blog.
 */

export type TeinteBlog = "brique" | "peche" | "mocha" | "safran" | "sable";

export interface RubriqueBlog2027 {
  readonly slug: string;
  /** Libellé affiché (celui du registre de navigation : « Mise en place de l’IA », jamais « Implémentation IA »). */
  readonly libelle: string;
  /** Une ligne d'appui (le hub ne reprend pas le texte des pages de prestation). */
  readonly appui: string;
  readonly teinte: TeinteBlog;
  /** Page de la prestation, sans préfixe de langue. */
  readonly prestation: { readonly href: string; readonly libelle: string };
  /** H1 de la rubrique : { avant, accent }. */
  readonly h1: { readonly avant: string; readonly accent: string; readonly apres?: string };
  /** Phrase « En bref » citable (≤ 40 mots). */
  readonly bref: string;
  /** Méta-description (120 à 155 caractères). */
  readonly description: string;
  /** Titre de la page (sans la marque, ajoutée par le gabarit). */
  readonly titre: string;
  readonly faq: ReadonlyArray<{ q: string; r: string }>;
  /** Titre de la FAQ de la rubrique (défaut : « Questions sur cette rubrique »). */
  readonly faqTitre?: { readonly avant: string; readonly accent: string };
}

const FAQ_COMMUNE_RUBRIQUE = (sujet: string) =>
  [
    {
      q: `Comment sont choisis les articles de la rubrique ${sujet} ?`,
      r: "Chaque article répond à une question que se posent les dirigeants au moment de décider quoi faire de l’IA. Les articles sont mis à jour quand une règle ou un outil change, et la date de mise à jour est toujours affichée.",
    },
    {
      q: "Qui écrit les articles ?",
      r: "Les articles sont rédigés avec l’aide d’une IA générative, sous la direction de Williams Jullin, fondateur d’Axion-IA.com, puis relus avant publication. Chaque article indique son auteur et ses dates.",
    },
    {
      q: "Comment passer de la lecture à l’action ?",
      r: "Réservez un échange avec Axion-IA.com, en visio ou par téléphone, gratuit et sans engagement. Vous y exposez votre situation, et nous vous disons s’il y a quelque chose à faire.",
    },
  ] as const;

export const RUBRIQUES_BLOG_2027: ReadonlyArray<RubriqueBlog2027> = [
  {
    slug: "blog-audits-ia",
    libelle: "Audit IA",
    appui: "Où l’IA vous fait gagner du temps, chiffré.",
    teinte: "brique",
    prestation: { href: "/audit", libelle: "Voir la prestation" },
    h1: { avant: "Audit ", accent: "IA", apres: " : les articles" },
    bref: "Cette rubrique du blog d’Axion-IA.com rassemble les articles sur l’audit de l’IA : repérer où l’IA aide votre entreprise, ce qu’il faut vérifier avant de se lancer, et comment décider avec des éléments concrets.",
    description:
      "Audit IA : les articles du blog Axion-IA.com pour repérer où l’IA aide votre entreprise, ce qu’il faut vérifier et comment décider.",
    titre: "Audit IA : articles du blog",
    faq: [
      {
        q: "À quoi sert un audit IA ?",
        r: "À repérer, avec vos équipes, les tâches où l’IA peut aider, avant tout investissement. Il donne une liste claire de ce qui vaut la peine d’être essayé, et de ce qu’il vaut mieux laisser de côté.",
      },
      ...FAQ_COMMUNE_RUBRIQUE("Audit IA"),
    ],
  },
  {
    slug: "blog-formations-ia",
    libelle: "Formations IA",
    appui: "Vos équipes à l’aise avec l’IA.",
    teinte: "peche",
    prestation: { href: "/formations", libelle: "Voir la prestation" },
    h1: { avant: "Formations ", accent: "IA", apres: " : les articles" },
    bref: "Cette rubrique du blog d’Axion-IA.com rassemble les articles sur la formation à l’IA : comment former une équipe sur ses propres dossiers, quelles notions et quels réflexes acquérir, et quelles limites connaître.",
    description:
      "Formations IA : les articles du blog Axion-IA.com pour former vos équipes sur leurs propres dossiers, avec les bons réflexes et les limites.",
    titre: "Formations IA : articles du blog",
    faq: [
      {
        q: "Faut-il être technicien pour se former à l’IA ?",
        r: "Non. Les formations partent des tâches de chaque personne et expliquent les mots difficiles. L’objectif est de savoir quoi demander à l’IA, comment vérifier le résultat et quand s’en passer.",
      },
      ...FAQ_COMMUNE_RUBRIQUE("Formations IA"),
    ],
  },
  {
    slug: "blog-implementations-ia",
    libelle: "Mise en place de l’IA",
    appui: "L’IA branchée sur vos outils, vérifiée.",
    teinte: "mocha",
    prestation: { href: "/implementation", libelle: "Voir la prestation" },
    h1: { avant: "Gagner du temps avec l’", accent: "IA", apres: " : les articles pratiques" },
    faqTitre: { avant: "Questions sur l’IA en ", accent: "pratique" },
    bref: "Rendre du temps à vos équipes, tâche par tâche : cette rubrique du blog d’Axion-IA.com dit quelles tâches confier à l’IA, comment la relier à vos outils, vérifier le résultat et faire durer l’usage.",
    description:
      "Gagner du temps avec l’IA : quelles tâches confier, comment relier l’IA à vos outils et vérifier le résultat. Les articles du blog Axion-IA.com.",
    titre: "Gagner du temps avec l’IA : articles du blog",
    faq: [
      {
        q: "Par où commencer pour mettre l’IA en pratique ?",
        r: "Par une tâche répétitive, bien délimitée et facile à vérifier : tri de messages, préparation d’un dossier, synthèse d’une réunion. On la réalise avec l’IA, on contrôle le résultat, puis on étend progressivement à d’autres tâches une fois la méthode éprouvée.",
      },
      {
        q: "Faut-il changer ses outils pour utiliser l’IA ?",
        r: "Pas forcément. L’IA se relie souvent aux outils que vous utilisez déjà : messagerie, tableurs, logiciels métier. Le choix dépend de vos outils actuels, de la sensibilité de vos données et de la manière dont votre équipe travaille au quotidien, tâche après tâche.",
      },
      {
        q: "Qui vérifie le travail de l’IA ?",
        r: "Toujours une personne de l’entreprise. L’IA prépare, propose et trie ; l’humain contrôle et valide, surtout pour les prix, les engagements et les références citées. Un résultat non relu ne doit jamais partir chez un client ou un acheteur.",
      },
      {
        q: "Comment sont choisis les articles de cette rubrique ?",
        r: "Chaque article répond à une question que se posent les dirigeants au moment de passer à l’action : quelle tâche confier, avec quel outil, avec quels contrôles. Les articles sont mis à jour quand une règle ou un outil change, et la date de mise à jour est toujours affichée.",
      },
    ],
  },
  {
    slug: "blog-coaching-1-to-1",
    libelle: "Coaching IA",
    appui: "Un coaching IA à votre rythme.",
    teinte: "safran",
    prestation: { href: "/un-a-un", libelle: "Voir la prestation" },
    h1: { avant: "Coaching ", accent: "IA", apres: " : les articles" },
    bref: "Cette rubrique du blog d’Axion-IA.com rassemble les articles sur le coaching à l’IA : comment un dirigeant ou un collaborateur s’approprie l’IA en tête-à-tête avec un expert, à son rythme et sur ses propres sujets.",
    description:
      "Coaching IA : les articles du blog Axion-IA.com sur le coaching d’un dirigeant ou d’un collaborateur en tête-à-tête, à son rythme.",
    titre: "Coaching IA : articles du blog",
    faq: [
      {
        q: "À qui s’adresse le coaching à l’IA ?",
        r: "À un dirigeant ou à un collaborateur qui veut s’approprier l’IA sur ses propres sujets, en tête-à-tête, sans suivre un programme collectif. Le rythme et les thèmes se décident ensemble.",
      },
      ...FAQ_COMMUNE_RUBRIQUE("Coaching IA"),
    ],
  },
  {
    slug: "blog-sites-web-augmentes",
    libelle: "Sites web IA",
    appui: "Un site qui répond à vos clients.",
    teinte: "sable",
    // Offre « sites web avec IA » retirée (22/12/2026) : la rubrique reste, son lien mène à la mise en place.
    prestation: { href: "/implementation", libelle: "Voir la mise en place de l’IA" },
    h1: { avant: "Sites web ", accent: "IA", apres: " : les articles" },
    bref: "Cette rubrique du blog d’Axion-IA.com rassemble les articles sur les sites web qui s’appuient sur l’IA : contenus, recherche, réponses aux visiteurs et maintenance, sans perdre le ton de l’entreprise.",
    description:
      "Sites web IA : les articles du blog Axion-IA.com sur les contenus, la recherche et les réponses aux visiteurs d’un site qui s’appuie sur l’IA.",
    titre: "Sites web IA : articles du blog",
    faq: [
      {
        q: "Qu’apporte l’IA à un site web ?",
        r: "Elle aide à répondre aux questions des visiteurs, à garder des contenus à jour et à améliorer la recherche interne. Le site garde le ton de l’entreprise, et une personne relit ce qui est publié.",
      },
      ...FAQ_COMMUNE_RUBRIQUE("Sites web IA"),
    ],
  },
];

export function rubrique2027(slug: string | null | undefined): RubriqueBlog2027 | undefined {
  return RUBRIQUES_BLOG_2027.find((r) => r.slug === slug);
}

/** Hub /blog. */
export const HUB_BLOG_2027 = {
  titre: "Blog IA en entreprise : guides et analyses",
  description:
    "Guides, analyses et définitions pour décider quoi faire de l’IA dans votre entreprise. Audit, formation, mise en place, coaching et sites web.",
  h1: { avant: "Le blog de l’IA en ", accent: "entreprise" },
  bref: "Du temps rendu sur les tâches répétitives, des décisions prises sur des chiffres à jour : le blog d’Axion-IA.com publie des guides, des analyses et des définitions pour les dirigeants. Chaque article indique son auteur et sa date.",
  pastille: "Guides · analyses · définitions",
  faq: [
    {
      q: "Qui écrit les articles du blog d’Axion-IA.com ?",
      r: "Les articles sont rédigés avec l’aide d’une IA générative, sous la direction de Williams Jullin, fondateur d’Axion-IA.com, puis relus avant publication. Chaque article indique son auteur, son temps de lecture, sa date de publication et sa date de dernière mise à jour.",
    },
    {
      q: "Les articles du blog sont-ils mis à jour ?",
      r: "Oui. La date de dernière mise à jour est affichée sur chaque article. Quand une règle, un outil ou une pratique change, l’article est corrigé, pour qu’il reste exact et pas seulement récent. Les anciens articles ne sont donc pas laissés tels quels.",
    },
    {
      q: "Pour qui sont écrits ces articles ?",
      r: "Pour les dirigeants et les responsables d’entreprises, d’associations, de collectivités et d’organisations, quelle que soit leur taille, qui veulent comprendre l’IA et décider quoi en faire. Aucune connaissance technique n’est nécessaire : les mots difficiles sont expliqués, ou renvoient au glossaire.",
    },
    {
      q: "Comment passer de la lecture à l’action ?",
      r: "Réservez un échange avec Axion-IA.com, en visio ou par téléphone, gratuit et sans engagement. Vous y exposez votre situation, et nous vous disons s’il y a quelque chose à faire. Pour approfondir un sujet, le guide IA et le glossaire complètent les articles.",
    },
  ],
  allerPlusLoin: [
    { href: "/guide-ia", titre: "Le guide IA pour l’entreprise", appui: "Par où commencer" },
    { href: "/glossaire", titre: "Le glossaire de l’IA", appui: "Les mots, expliqués" },
    { href: "/faq", titre: "Les questions fréquentes", appui: "Réponses courtes" },
    { href: "/roi", titre: "Le simulateur de gains", appui: "Chiffrez le temps gagné" },
  ],
} as const;

/** Une facette n'est liée (et indexée) que si elle compte au moins ce nombre d'articles (fiche SEO). */
export const SEUIL_FACETTE = 3;

/** Articles d'une page de facette : mot du H1 selon le type. */
export const FACETTES_2027 = {
  secteur: {
    surtitre: "Secteur",
    h1: (nom: string): string => `Articles sur l’IA : ${nom}`,
    liste: "Les articles de ce secteur",
    changer: "Changer de secteur",
  },
  taille: {
    surtitre: "Taille",
    h1: (nom: string) => `Articles sur l’IA : ${nom}`,
    liste: "Les articles pour cette taille",
    changer: "Changer de taille",
  },
  service: {
    surtitre: "Besoin",
    h1: (nom: string) => `Articles sur l’IA : ${nom}`,
    liste: "Les articles pour ce besoin",
    changer: "Changer de besoin",
  },
  tag: {
    surtitre: "Thème",
    h1: (nom: string) => `Articles sur l’IA : ${nom}`,
    liste: "Les articles de ce thème",
    changer: "",
  },
  auteur: {
    surtitre: "Auteur",
    h1: (nom: string) => `Les articles de ${nom}`,
    liste: "Les articles de cet auteur",
    changer: "",
  },
} as const;
export type TypeFacette2027 = keyof typeof FACETTES_2027;

/** H1 d'une facette « secteur » : « IA dans l’industrie : les articles pour gagner du temps » (maquette). */
const SECTEUR_H1: Record<string, { avant: string; accent: string }> = {
  Industrie: { avant: "IA dans l’", accent: "industrie" },
  "Comptabilité & expertise": { avant: "IA dans la ", accent: "comptabilité et l’expertise" },
  Juridique: { avant: "IA dans le ", accent: "juridique" },
  "Banque & finance": { avant: "IA dans la ", accent: "banque et la finance" },
  Conseil: { avant: "IA dans le ", accent: "conseil" },
  Santé: { avant: "IA dans la ", accent: "santé" },
  Retail: { avant: "IA dans le ", accent: "retail" },
  "E-commerce": { avant: "IA dans l’", accent: "e-commerce" },
  Logistique: { avant: "IA dans la ", accent: "logistique" },
  "Agro-alimentaire": { avant: "IA dans l’", accent: "agro-alimentaire" },
  Tech: { avant: "IA dans la ", accent: "tech" },
  SaaS: { avant: "IA dans le ", accent: "SaaS" },
  Tourisme: { avant: "IA dans le ", accent: "tourisme" },
  Éducation: { avant: "IA dans l’", accent: "éducation" },
  Immobilier: { avant: "IA dans l’", accent: "immobilier" },
};

export function h1Facette2027(type: TypeFacette2027, nom: string) {
  if (type === "secteur") {
    const t = SECTEUR_H1[nom];
    if (t) return { ...t, apres: " : les articles pour gagner du temps" };
  }
  return FACETTES_2027[type].h1(nom);
}

/** Page de secteur liée depuis une facette « secteur » (bouton « Voir la page … »), sans préfixe de langue. */
export const PAGE_SECTEUR_FACETTE: Record<string, { href: string; libelle: string }> = {
  industrie: { href: "/secteurs/industrie_logistique", libelle: "Industrie et logistique" },
  logistique: { href: "/secteurs/industrie_logistique", libelle: "Industrie et logistique" },
  immobilier: { href: "/secteurs/btp_immobilier", libelle: "BTP et immobilier" },
};
