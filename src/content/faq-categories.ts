// FAQ — catégories thématiques (SSOT hubs `/faq/par-thematique[/<categorie>]`).
// Fix audit FAQ 2026-05-31 (axe C1) : silo hub → catégorie → page Q/A.
// Les `slug` DOIVENT correspondre à l'enum Prisma `FAQCategory`
// (prisma/schema.prisma : general | interventions | implementation | audit |
// pricing | process). Toute nouvelle catégorie = ajouter ici + dans l'enum.

export interface FaqCategoryDef {
  /** = valeur de l'enum Prisma `FAQCategory`. */
  readonly slug: string;
  readonly labelFr: string;
  readonly labelEn: string;
  readonly descFr: string;
  readonly descEn: string;
  /** SEO (V5b, FR) — optionnels : la page retombe sur son gabarit sans eux. */
  readonly titreMeta?: string;
  readonly descriptionMeta?: string;
  readonly h1?: string;
  readonly reponseDirecte?: string;
}

export const FAQ_CATEGORIES: ReadonlyArray<FaqCategoryDef> = [
  {
    slug: "general",
    labelFr: "Général",
    labelEn: "General",
    descFr: "Qui est Axion-IA.com, périmètre d'intervention, fonctionnement global.",
    descEn: "Who Axion-IA.com is, scope of work, how it all works.",
    titreMeta: "FAQ : qui nous sommes, comment ça marche · Axion-IA.com",
    descriptionMeta:
      "Qui est Axion-IA.com, où intervient-on, comment se passe une collaboration ? Les réponses aux questions générales sur l’IA en entreprise, en mots simples.",
    h1: "Questions générales : qui est Axion-IA.com, comment ça marche",
    reponseDirecte:
      "Axion-IA.com est une entreprise française. Cette page répond aux questions générales : qui nous sommes, où nos collaborateurs interviennent (partout en France) et comment se déroule une collaboration, de la première prise de contact à la remise du rapport. Chaque réponse tient en quelques lignes.",
  },
  {
    slug: "interventions",
    labelFr: "Formations IA",
    labelEn: "AI training",
    descFr:
      "Formations et sessions IA sur site et à distance, ateliers, montée en compétence des équipes.",
    descEn: "On-site and remote AI training and sessions, workshops, team upskilling.",
    titreMeta: "FAQ formation IA : former vos équipes · Axion-IA.com",
    descriptionMeta:
      "Comment vos équipes sont formées à l’IA, sur quels outils, que préparer avant ? Les réponses aux questions fréquentes sur la formation IA de vos équipes.",
    h1: "Questions sur la formation IA de vos équipes",
    reponseDirecte:
      "Cette page répond aux questions sur la formation de vos équipes à l’IA : comment elle se passe, ce qu’il faut préparer, ce que vos équipes savent faire ensuite. La Journée IA, elle, se passe toujours dans vos locaux : voyez sa page. Chaque réponse est courte et sans jargon.",
  },
  {
    slug: "implementation",
    labelFr: "Mise en place de l’IA",
    labelEn: "Implementation",
    descFr: "Automatisations, IA sur mesure, intégrations, délais de mise en œuvre.",
    descEn: "Automation, custom AI, integrations, delivery timelines.",
    titreMeta: "FAQ mise en place de l’IA : outils, étapes · Axion-IA.com",
    descriptionMeta:
      "Comment une automatisation est mise en place, à quels outils elle se relie, quelles étapes suivre ? Les réponses aux questions sur la mise en place de l’IA.",
    h1: "Questions sur la mise en place de l’IA dans votre entreprise",
    reponseDirecte:
      "Cette page répond aux questions sur la mise en place de l’IA : comment on automatise une tâche, comment l’IA se relie à vos outils existants, quelles étapes suivre et ce qui se passe après la livraison. Les réponses sont courtes et écrites pour un dirigeant, pas pour un informaticien.",
  },
  {
    slug: "audit",
    labelFr: "Audit IA",
    labelEn: "AI audit",
    descFr: "Diagnostic, ROI chiffré, livrables d'un audit IA.",
    descEn: "Diagnosis, quantified ROI, AI audit deliverables.",
    titreMeta: "FAQ audit IA : ce que vous recevez · Axion-IA.com",
    descriptionMeta:
      "En quoi consiste un audit IA, que contient le rapport, comment les gains sont chiffrés ? Les réponses aux questions fréquentes sur l’audit IA en entreprise.",
    h1: "Questions sur l’audit IA : ce que vous recevez",
    reponseDirecte:
      "Cette page répond aux questions sur l’audit IA : en quoi il consiste, comment les gains sont chiffrés, ce que contient le rapport et comment il se déroule. Pour le détail de l’offre, voyez la page Audit. Chaque réponse tient en quelques lignes.",
  },
  {
    slug: "pricing",
    labelFr: "Tarifs & facturation",
    labelEn: "Pricing & billing",
    descFr: "Devis, modalités de paiement, TVA, annulation.",
    descEn: "Quotes, payment terms, VAT, cancellation.",
    titreMeta: "FAQ tarifs : devis, TVA, paiement · Axion-IA.com",
    descriptionMeta:
      "Combien ça coûte, comment se passe le paiement, que dit le devis, que se passe-t-il en cas d’annulation ? Les réponses aux questions sur les tarifs.",
    h1: "Questions sur les tarifs et la facturation",
    reponseDirecte:
      "Cette page répond aux questions sur les tarifs et la facturation : comment le prix est établi, ce que contient le devis, comment se fait le paiement et ce qui se passe en cas d’annulation. Les prix à jour sont toujours sur la page Tarifs. Chaque réponse tient en quelques lignes.",
  },
  {
    slug: "process",
    labelFr: "Process & méthode",
    labelEn: "Process & method",
    descFr: "Réservation, déroulé, RGPD.",
    descEn: "Booking, process, GDPR.",
    titreMeta: "FAQ déroulé d’une mission IA : de A à Z · Axion-IA.com",
    descriptionMeta:
      "Comment se passe une mission, de la prise de contact à la remise du rapport ? Les réponses aux questions sur le déroulé et sur vos données personnelles.",
    h1: "Questions sur le déroulé d’une mission et la protection des données",
    reponseDirecte:
      "Cette page répond aux questions sur la façon dont une mission se déroule : le premier contact, ce que font nos collaborateurs, la remise du rapport, et ce qui concerne vos données personnelles. Chaque réponse est courte et écrite sans jargon.",
  },
  {
    slug: "sites-web",
    labelFr: "Sites web & SaaS augmentés à l'IA",
    labelEn: "AI-augmented websites & SaaS",
    descFr:
      "Création de sites web et d'applications SaaS sur mesure augmentés à l'intelligence artificielle.",
    descEn: "Custom AI-augmented websites and SaaS applications.",
    titreMeta: "FAQ site web avec IA : chatbot, recherche · Axion-IA.com",
    descriptionMeta:
      "Un chatbot sur votre site, une recherche plus intelligente, sans refonte ? Les réponses aux questions fréquentes sur l’ajout de l’IA à un site web.",
    h1: "Questions sur l’IA sur votre site web",
    reponseDirecte:
      "Cette page répond aux questions sur l’ajout de l’IA à un site web : un chatbot qui répond avec vos contenus, une recherche plus intelligente, des recommandations, avec ou sans refonte du site. Chaque réponse est courte et écrite pour un dirigeant, pas pour un développeur.",
  },
  {
    slug: "un-a-un",
    labelFr: "Coaching IA 1-to-1",
    labelEn: "1-to-1 AI coaching",
    descFr: "Accompagnement et coaching IA individuel pour dirigeants, cadres et managers.",
    descEn: "Individual AI coaching and support for executives, managers and team leads.",
  },
];

export function getFaqCategory(slug: string): FaqCategoryDef | undefined {
  return FAQ_CATEGORIES.find((c) => c.slug === slug);
}

export function getAllFaqCategorySlugs(): ReadonlyArray<string> {
  return FAQ_CATEGORIES.map((c) => c.slug);
}
