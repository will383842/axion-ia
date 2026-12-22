// SSOT — Images éditoriales des pages FAQ (alt/dimensions/URL crawlable).
//
// Séparé des crédits Unsplash (`faq-photos.ts`, auto-généré par le script de
// curation) : ici on tient les `alt`/`name` SEO/a11y et les dimensions réelles.
// Consommé par :
//   1. Les pages FAQ (rendu `<Image>` du héro + <UnsplashCredit>).
//   2. Le manifeste `page-images.ts` (JSON-LD ImageObject + sitemap images) via
//      `FAQ_PAGE_IMAGES` pour les chemins statiques (hub, index thématiques, 8
//      catégories). Les fiches `/faq/[slug]` (dynamiques) réutilisent l'image de
//      leur catégorie en rendu, sans entrée sitemap dédiée.
//
// `slot` = "hub" | "topics" | slug de catégorie FAQ (cf. faq-categories.ts).
// Toutes les photos sont produites en 1280×960 (4:3) par le script de curation.

export interface FaqImage {
  readonly src: string;
  readonly nameFr: string;
  readonly nameEn: string;
  readonly altFr: string;
  readonly altEn: string;
  readonly width: number;
  readonly height: number;
}

const W = 1280;
const H = 960;
const base = (slot: string) => `/illustrations/faq/${slot}.avif`;

export const FAQ_IMAGES: Record<string, FaqImage> = {
  hub: {
    src: base("hub"),
    nameFr: "FAQ Axion-IA.com — base de connaissances IA en entreprise",
    nameEn: "Axion-IA.com FAQ — enterprise AI knowledge base",
    altFr:
      "Bureau avec deux écrans, clavier et casque audio, fauteuil noir et murs sombres décorés",
    altEn:
      "Axion-IA.com knowledge base: answers to frequently asked questions about enterprise artificial intelligence — sessions, audit, implementation, pricing.",
    width: W,
    height: H,
  },
  topics: {
    src: base("topics"),
    nameFr: "FAQ Axion-IA.com par thématique",
    nameEn: "Axion-IA.com FAQ by topic",
    altFr:
      "Bureau en bois clair avec une plante, un iMac, un calendrier mural et des chaises blanches",
    altEn:
      "Axion-IA.com FAQ organised by topic: families of questions about enterprise AI — training, implementation, audit, pricing, GDPR, coaching.",
    width: W,
    height: H,
  },
  general: {
    src: base("general"),
    nameFr: "Axion-IA.com — IA opérationnelle pour les entreprises françaises",
    nameEn: "Axion-IA.com — French operational AI consultancy",
    altFr:
      "Réunion autour d'une longue table en bois : plusieurs personnes prennent des notes, carnets posés devant elles",
    altEn:
      "Axion-IA.com team in a meeting — French operational AI consultancy supporting small businesses, SMEs, associations and local authorities in their AI transformation.",
    width: W,
    height: H,
  },
  interventions: {
    src: base("interventions"),
    nameFr: "Formation IA en entreprise Axion-IA.com",
    nameEn: "Axion-IA.com enterprise AI training",
    altFr:
      "Séance de formation dans une salle de réunion : l'animateur parle, les participants suivent sur leurs portables",
    altEn:
      "Enterprise AI training session led by Axion-IA.com — upskilling teams on artificial intelligence tools, on site and remotely.",
    width: W,
    height: H,
  },
  implementation: {
    src: base("implementation"),
    nameFr: "Implémentation IA sur mesure Axion-IA.com",
    nameEn: "Axion-IA.com custom AI implementation",
    altFr: "Gros plan sur du code informatique coloré affiché sur un écran sombre",
    altEn:
      "Development and implementation of custom AI solutions by Axion-IA.com — automation, generative AI and integrations into the company's business tools.",
    width: W,
    height: H,
  },
  audit: {
    src: base("audit"),
    nameFr: "Audit IA Axion-IA.com",
    nameEn: "Axion-IA.com AI audit",
    altFr:
      "Mains sur le clavier d'un ordinateur portable affichant des courbes de données, une grande fenêtre derrière",
    altEn:
      "Axion-IA.com AI audit — diagnosis and data analysis to identify automation opportunities and quantify the ROI of artificial intelligence.",
    width: W,
    height: H,
  },
  pricing: {
    src: base("pricing"),
    nameFr: "Tarifs et facturation Axion-IA.com",
    nameEn: "Axion-IA.com pricing and billing",
    altFr:
      "Formulaires imprimés, calculatrice sur un téléphone et stylo posés sur une table blanche",
    altEn:
      "Pricing and billing of Axion-IA.com AI services — quotes, budget, VAT and payment terms for training, audits and implementations.",
    width: W,
    height: H,
  },
  process: {
    src: base("process"),
    nameFr: "Méthode et process Axion-IA.com",
    nameEn: "Axion-IA.com method and process",
    altFr:
      "Atelier d'équipe dans un loft : un animateur debout près d'un tableau de notes, trois collègues assis",
    altEn:
      "Axion-IA.com method and process — how an AI mission unfolds, from booking to delivery, with a GDPR framework.",
    width: W,
    height: H,
  },
  "sites-web": {
    src: base("sites-web"),
    nameFr: "Sites web et SaaS augmentés à l'IA Axion-IA.com",
    nameEn: "Axion-IA.com AI-augmented websites and SaaS",
    altFr:
      "Ordinateur portable affichant l'interface de gestion d'un site web, une tasse noire posée à côté",
    altEn:
      "Creation of AI-augmented websites and SaaS applications by Axion-IA.com — custom interfaces and AI-driven experiences.",
    width: W,
    height: H,
  },
  "un-a-un": {
    src: base("un-a-un"),
    nameFr: "Coaching IA individuel 1-to-1 Axion-IA.com",
    nameEn: "Axion-IA.com 1-to-1 AI coaching",
    altFr:
      "Deux femmes face à face autour d'une table en bois : l'une, souriante, prend des notes devant un ordinateur portable",
    altEn:
      "Axion-IA.com 1-to-1 AI coaching for executives, managers and team leads — personalised support to master artificial intelligence.",
    width: W,
    height: H,
  },
};

/** Image d'une catégorie/slot, avec repli sur l'image « général » puis « hub ». */
export function getFaqImage(slot: string): FaqImage {
  return FAQ_IMAGES[slot] ?? FAQ_IMAGES.general ?? FAQ_IMAGES.hub!;
}
