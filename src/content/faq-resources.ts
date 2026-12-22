import { CAS_CONCRETS_AFFICHES } from "@/content/preuves-sociales";
// FAQ — liens internes contextuels curés par catégorie (SSOT maillage).
// Refonte premium hub FAQ 2026-06-01 : le reader `FaqItem` n'expose aucun champ
// de liens (la DB ne porte ni `tags` ni `relatedLinks`), donc le maillage
// contextuel est piloté ici, par catégorie. 100 % interne (décision Will
// 2026-06-01 : pas de liens externes, on ne dilue pas le PageRank).
//
// Les `href` sont SANS préfixe locale ; le composant consommateur préfixe
// `/${locale}`. Les slugs de catégorie DOIVENT correspondre à `FAQ_CATEGORIES`
// (cf. `faq-categories.ts` + enum Prisma `FAQCategory`).

export interface FaqResourceLink {
  /** Chemin canonique sans locale, ex. "/audit". */
  readonly href: string;
  readonly labelFr: string;
  readonly labelEn: string;
  readonly descFr: string;
  readonly descEn: string;
}

// Liens « toujours utiles » servant de complément/fallback (réservation +
// contact restent pertinents quelle que soit la thématique).
const RESERVER: FaqResourceLink = {
  href: "/appel",
  labelFr: "Réserver un appel",
  labelEn: "Book a call",
  descFr: "Échanger avec un expert et démarrer concrètement.",
  descEn: "Talk to an expert and get started.",
};

export const FAQ_CATEGORY_RESOURCES: Record<string, ReadonlyArray<FaqResourceLink>> = {
  general: [
    {
      href: "/a-propos",
      labelFr: "À propos d'Axion-IA.com",
      labelEn: "About Axion-IA.com",
      descFr: "Mission, approche et périmètre d'intervention.",
      descEn: "Mission, approach and scope of work.",
    },
    {
      href: "/formations",
      labelFr: "Nos formations IA",
      labelEn: "Our AI training",
      descFr: "Formations, ateliers et accompagnements proposés.",
      descEn: "Training, workshops and support offered.",
    },
    {
      href: "/tarifs",
      labelFr: "Tarifs",
      labelEn: "Pricing",
      descFr: "Devis et modalités, sans surprise.",
      descEn: "Quotes and terms, no surprises.",
    },
  ],
  interventions: [
    {
      href: "/formations",
      labelFr: "Formations IA",
      labelEn: "AI training",
      descFr: "Le détail des formats sur site et à distance.",
      descEn: "Details of on-site and remote formats.",
    },
    {
      href: "/methodologie",
      labelFr: "Notre méthode",
      labelEn: "Our method",
      descFr: "Comment se déroule une intervention, étape par étape.",
      descEn: "How a session unfolds, step by step.",
    },
    RESERVER,
  ],
  implementation: [
    {
      href: "/implementation",
      labelFr: "Implémentation IA",
      labelEn: "AI implementation",
      descFr: "Automatisations, IA sur mesure et intégrations.",
      descEn: "Automation, custom AI and integrations.",
    },
    {
      href: "/stack-ia",
      labelFr: "Notre stack IA",
      labelEn: "Our AI stack",
      descFr: "Les outils et modèles que nous mettons en œuvre.",
      descEn: "The tools and models we deploy.",
    },
    {
      href: "/cas-concrets",
      labelFr: "Cas concrets",
      labelEn: "Case studies",
      descFr: "Des réalisations et résultats mesurés.",
      descEn: "Real deliverables and measured results.",
    },
  ],
  audit: [
    {
      href: "/audit",
      labelFr: "Audit IA",
      labelEn: "AI audit",
      descFr: "Diagnostic, périmètre et livrables d'un audit.",
      descEn: "Diagnosis, scope and audit deliverables.",
    },
    {
      href: "/roi",
      labelFr: "ROI de l'IA",
      labelEn: "AI ROI",
      descFr: "Comment nous chiffrons le retour sur investissement.",
      descEn: "How we quantify return on investment.",
    },
    RESERVER,
  ],
  pricing: [
    {
      href: "/tarifs",
      labelFr: "Tarifs détaillés",
      labelEn: "Detailed pricing",
      descFr: "Devis, TVA et modalités de paiement.",
      descEn: "Quotes, VAT and payment terms.",
    },
    {
      href: "/demande-devis",
      labelFr: "Demander un devis",
      labelEn: "Request a quote",
      descFr: "Une estimation adaptée à votre besoin.",
      descEn: "An estimate tailored to your need.",
    },
    RESERVER,
  ],
  process: [
    {
      href: "/methodologie",
      labelFr: "Méthodologie",
      labelEn: "Methodology",
      descFr: "Réservation et déroulé.",
      descEn: "Booking and process.",
    },
    {
      href: "/rgpd",
      labelFr: "RGPD & données",
      labelEn: "GDPR & data",
      descFr: "Souveraineté des données et conformité UE.",
      descEn: "Data sovereignty and EU compliance.",
    },
    RESERVER,
  ],
  "sites-web": [
    {
      // Offre « sites web avec IA » retirée (22/12/2026) : la mise en place reprend le besoin.
      href: "/implementation",
      labelFr: "Mise en place de l’IA",
      labelEn: "AI implementation",
      descFr: "L’IA branchée sur vos outils, dont votre site.",
      descEn: "AI plugged into your tools, including your website.",
    },
    {
      href: "/cas-concrets",
      labelFr: "Cas concrets",
      labelEn: "Case studies",
      descFr: "Des projets web livrés et leurs résultats.",
      descEn: "Delivered web projects and their results.",
    },
    {
      href: "/demande-devis",
      labelFr: "Demander un devis",
      labelEn: "Request a quote",
      descFr: "Cadrer votre projet et obtenir une estimation.",
      descEn: "Scope your project and get an estimate.",
    },
  ],
  "un-a-un": [
    {
      href: "/un-a-un",
      labelFr: "Coaching IA 1-to-1",
      labelEn: "1-to-1 AI coaching",
      descFr: "Accompagnement individuel des dirigeants et managers.",
      descEn: "Individual support for executives and managers.",
    },
    {
      href: "/formations",
      labelFr: "Toutes nos formations",
      labelEn: "All our training",
      descFr: "Formats collectifs en complément du 1-to-1.",
      descEn: "Group formats alongside 1-to-1 coaching.",
    },
    RESERVER,
  ],
};

const DEFAULT_RESOURCES: ReadonlyArray<FaqResourceLink> = FAQ_CATEGORY_RESOURCES.general ?? [];

/**
 * Liens internes contextuels pour une catégorie FAQ.
 * Fallback sur `general` pour toute catégorie inconnue (ex. legacy/KB).
 */
export function getFaqResources(category: string): ReadonlyArray<FaqResourceLink> {
  const liens = FAQ_CATEGORY_RESOURCES[category] ?? DEFAULT_RESOURCES;
  // Cas concrets éteints (2026-11-08) : pas de lien vers une page en 404.
  return CAS_CONCRETS_AFFICHES ? liens : liens.filter((l) => l.href !== "/cas-concrets");
}
