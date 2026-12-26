// Content pack — Module 3 Implémentation IA (10 pages).
// Purple #7a3dff accent. Source: docs 04 + 22.
// Sprint 7 baseline. Note: ban du mot « formation » levé 2026-05-07 (ADR
// `axionia/docs/adr/0003-lift-formation-ban.md`) — vocabulaire libre désormais.
// Sprint 14.10.5 (2026-05-08) : prix IA custom dérivés de pricing.ts (SSOT).
// 2026-08-15 : les `answer` FR, les 3 paliers de maturité et le titre de la
// section chiffrée disent désormais CE QUI EST LIVRÉ — ce qui tourne en
// production, la documentation, la reprise en main par vos équipes — plutôt que
// des bénéfices vagues. L'implémentation est une prestation de CONSEIL (pas une
// action de formation) : aucune garantie de résultat, aucun chiffre de
// performance inventé. Les blocs `benefits` / `metrics` / `faqs` FR restent
// portés par `implementation-fr-overrides.ts` (les valeurs ci-dessous ne sont
// que le repli de forme).

import { IMPLEMENTATION_TIERS, getTierById } from "./pricing";
import { IMPL_FR_OVERRIDES } from "./implementation-fr-overrides";

const IA_CUSTOM_TIER = getTierById(IMPLEMENTATION_TIERS, "impl-ia-custom");
// R7 (ordre de Williams du 08/11/2026) : le titre ne porte plus la fourchette de prix.

export type ImplementationSlug =
  | "ia-custom"
  | "chatbot"
  | "processus"
  | "structuration"
  | "crm-erp"
  | "documents"
  | "agents"
  | "integrations"
  | "no-code";

interface ImplementationContent {
  slug: ImplementationSlug;
  pathFr: string;
  pathEn: string;
  fr: PageCopy;
  en: PageCopy;
}

interface PageCopy {
  eyebrow: string;
  title: string;
  answer: string;
  priceEur?: number;
  ctaPrimary: string;
  ctaSecondary: string;
  benefitsTitle: string;
  benefits: ReadonlyArray<{ title: string; description: string }>;
  processTitle: string;
  processSteps: ReadonlyArray<{ title: string; description: string }>;
  metricsTitle: string;
  metrics: ReadonlyArray<{ number: string; suffix: string; label: string }>;
  faqTitle: string;
  faqs: ReadonlyArray<{ id: string; question: string; answer: string }>;
  ctaBlockTitle: string;
  ctaBlockDescription: string;
  /** Optional anti-fear "Pour qui ça marche" — 3 maturity levels (D7 parity v3). */
  maturity?: {
    title: string;
    eyebrow: string;
    intro?: string;
    levels: ReadonlyArray<{ rank: 1 | 2 | 3; name: string; description: string }>;
  };
  /** Optionnel — VRAIS témoignages uniquement (nominatifs, accord écrit). Aucun
   * aujourd'hui : les citations inventées ont été supprimées le 2026-10-09. */
  testimonials?: ReadonlyArray<{
    id: string;
    quote: string;
    author: string;
    role: string;
    avatar?: string;
    photographer?: string;
    photographerUrl?: string;
  }>;
  /** Optionnel — section "Pourquoi ce cas d'usage" (rendue après le hero). */
  why?: {
    title: string;
    /** Portion de fin du titre, mise en valeur terracotta italique serif. */
    titleEm?: string;
    intro?: string;
    points: ReadonlyArray<{ title: string; description: string }>;
  };
  metaSeo: { title: string; description: string };
}

export const IMPLEMENTATIONS: ReadonlyArray<ImplementationContent> = [
  {
    slug: "ia-custom",
    pathFr: "/implementation/ia-custom",
    pathEn: "/implementation/custom-ai",
    fr: makeFr({
      ...IMPL_FR_OVERRIDES["ia-custom"],
      eyebrow: "Service premium · Module 3",
      title: "IA sur mesure pour entreprise : conçue pour votre métier",
      answer:
        "Une IA sur mesure est construite pour votre entreprise : elle s’appuie sur vos données et se branche sur vos systèmes. Des collaborateurs dédiés la mettent en production, puis vous remettent son code et sa documentation d’exploitation pour la faire évoluer. Sur devis écrit, selon votre projet.",
      metaSeo: {
        title: "IA sur mesure pour entreprise : votre métier · Axion-IA.com",
        description:
          "Une IA conçue pour votre métier et reliée à vos systèmes, par des collaborateurs dédiés. Vous gardez le code et sa documentation. Sur devis écrit.",
      },
    }),
    en: makeEn({
      eyebrow: "Premium service · Module 3",
      title: "Custom enterprise AI (on quote)",
      answer: `Tailor-made AI implementation for demanding projects: models fine-tuned on your data, deep integration into your systems, dedicated team. Pricing on request, ${IA_CUSTOM_TIER.durationEn} delivery.`,
    }),
  },
  {
    slug: "chatbot",
    pathFr: "/implementation/chatbot",
    pathEn: "/implementation/chatbot",
    fr: makeFr({
      ...IMPL_FR_OVERRIDES["chatbot"],
      eyebrow: "Implémentation IA · Module 3",
      title: "Chatbot IA pour l’entreprise : moins d’attente",
      answer:
        "Un chatbot IA d’entreprise répond à vos clients ou à vos équipes à partir de vos propres documents. Nous le branchons sur votre site, Slack ou Teams, et nous écrivons avec vous les cas où il passe la main à un humain. Vos équipes mettent sa base à jour elles-mêmes, et vous suivez les conversations. Sur devis écrit.",
      metaSeo: {
        title: "Chatbot IA d’entreprise : moins d’attente · Axion-IA.com",
        description:
          "Les mêmes questions reviennent chaque jour ? Un chatbot IA y répond avec vos documents, sur votre site, Slack ou Teams. Vous suivez tout. Sur devis.",
      },
    }),
    en: makeEn({
      eyebrow: "AI implementation · Module 3",
      title: "Enterprise AI chatbots",
      answer:
        "Enterprise AI chatbot rollout: customer support, internal helpdesk, lead qualification. Slack/Teams/web integrations, RAG knowledge base over your documents, performance monitoring.",
    }),
  },
  {
    slug: "processus",
    pathFr: "/implementation/processus",
    pathEn: "/implementation/processes",
    fr: makeFr({
      ...IMPL_FR_OVERRIDES["processus"],
      eyebrow: "Implémentation IA · Module 3",
      title: "Automatiser vos processus métier, validations comprises",
      answer:
        "Nous automatisons vos processus métier : ordres de mission, validations, reporting, étapes qui dépendent d’une condition. Le flux tourne en production, branché sur vos outils (CRM, ERP, mail, agenda). Vous fixez les seuils de validation, suivez chaque exécution dans un journal et gardez le code et la documentation. Sur devis écrit.",
      metaSeo: {
        title: "Automatiser vos processus, vous validez · Axion-IA.com",
        description:
          "Ordres de mission, validations, reporting ? Un processus qui se répète devient un flux automatique, branché sur vos outils. Vous fixez les seuils. Sur devis.",
      },
    }),
    en: makeEn({
      eyebrow: "AI implementation · Module 3",
      title: "Automate your business processes",
      answer:
        "AI process automation: work orders, sign-offs, reporting, conditional workflows. Connection to your tools (CRM, ERP, mail, calendar). Measurable ROI.",
    }),
  },
  {
    slug: "structuration",
    pathFr: "/implementation/structuration",
    pathEn: "/implementation/structuring",
    fr: makeFr({
      ...IMPL_FR_OVERRIDES["structuration"],
      eyebrow: "Implémentation IA · Module 3",
      title: "Extraire les données des factures et PDF avec l’IA",
      answer:
        "Nous mettons en place une IA qui lit vos factures, contrats, PDF et e-mails, en extrait les données et les envoie vers vos logiciels. Chaque champ est contrôlé, et les cas douteux arrivent dans une file de relecture : vous gardez la main. Vos équipes arrêtent de ressaisir. Sur devis écrit.",
      metaSeo: {
        title: "Extraire les données des factures et PDF · Axion-IA.com",
        description:
          "Factures, contrats, e-mails, PDF : l’IA en extrait les données et les envoie dans vos outils. Un doute ? Relecture par vous. Sur devis écrit.",
      },
    }),
    en: makeEn({
      eyebrow: "AI implementation · Module 3",
      title: "Structure your business data",
      answer:
        "Turn unstructured data (emails, PDFs, contracts, invoices) into actionable JSON. AI parsing pipelines, quality control, push to your downstream systems.",
    }),
  },
  {
    slug: "crm-erp",
    pathFr: "/implementation/crm-erp",
    pathEn: "/implementation/crm-erp",
    fr: makeFr({
      ...IMPL_FR_OVERRIDES["crm-erp"],
      eyebrow: "Implémentation IA · Module 3",
      title: "IA reliée au CRM et à l’ERP : sans migration, dans vos propres champs",
      answer:
        "Nous relions l’IA à votre CRM et à votre ERP, sans rien migrer. Elle enrichit vos fiches, classe vos prospects, prépare vos prévisions de ventes et rédige vos comptes rendus. Les résultats s’écrivent dans vos propres champs, et les connecteurs vous sont documentés. Compatible Salesforce, HubSpot, Sage, Cegid et Microsoft Dynamics. Sur devis écrit.",
      metaSeo: {
        title: "IA reliée au CRM et à l’ERP, sans migration · Axion-IA.com",
        description:
          "Votre CRM et votre ERP restent en place : nous y relions l’IA. Fiches enrichies, prospects classés, prévisions, comptes rendus rédigés. Sur devis écrit.",
      },
    }),
    en: makeEn({
      eyebrow: "AI implementation · Module 3",
      title: "AI for CRM and ERP",
      answer:
        "Graft AI onto your CRM/ERP: record enrichment, lead scoring, sales forecasting, meeting summaries. Compatible with Salesforce, HubSpot, Sage, Microsoft Dynamics.",
    }),
  },
  {
    slug: "documents",
    pathFr: "/implementation/documents",
    pathEn: "/implementation/documents",
    fr: makeFr({
      ...IMPL_FR_OVERRIDES["documents"],
      eyebrow: "Implémentation IA · Module 3",
      title: "Automatiser vos devis et documents avec l’IA",
      answer:
        "L’IA prépare vos devis, contrats et comptes rendus à partir de vos modèles et de vos données ; vous relisez et vous envoyez. Elle lit aussi les documents que vous recevez, les range dans le bon dossier et retrouve une information en citant le document d’origine. Nous la mettons en place pour vous. Sur devis écrit.",
      metaSeo: {
        title: "Automatiser vos devis et documents avec l’IA · Axion-IA.com",
        description:
          "La paperasse ne mange plus vos soirées. L’IA prépare vos devis et documents depuis vos modèles et range les pièces reçues ; vous relisez. Sur devis écrit.",
      },
    }),
    en: makeEn({
      eyebrow: "AI implementation · Module 3",
      title: "AI document generation & analysis",
      answer:
        "AI-assisted document production (quotes, contracts, minutes) from templates and business data. AI reading of incoming documents for automatic extraction and classification.",
    }),
  },
  {
    slug: "agents",
    pathFr: "/implementation/agents",
    pathEn: "/implementation/agents",
    fr: makeFr({
      ...IMPL_FR_OVERRIDES["agents"],
      eyebrow: "Implémentation IA · Module 3",
      title: "L’IA enchaîne vos tâches, vous gardez la main",
      answer:
        "Une IA peut enchaîner plusieurs étapes à votre place : chercher, résumer, puis agir sur vos outils. Elle démarre en mode suggestion : elle propose, vous validez, et elle ne passe en autonomie qu’une fois son comportement vérifié. Chaque décision est notée dans un journal, et son code et ses consignes vous sont livrés. Sur devis écrit.",
      metaSeo: {
        title: "L’IA enchaîne vos tâches, vous gardez la main · Axion-IA.com",
        description:
          "Une IA qui enchaîne des étapes à votre place : recherche, synthèse, action sur vos outils. Elle propose, vous validez, chaque décision est notée. Sur devis.",
      },
    }),
    en: makeEn({
      eyebrow: "AI implementation · Module 3",
      title: "Autonomous AI agents",
      answer:
        "Deployment of AI agents capable of chaining multiple steps: search, synthesis, action on your systems. Use cases: prospecting, support, competitive intel, operations.",
    }),
  },
  {
    slug: "integrations",
    pathFr: "/implementation/integrations",
    pathEn: "/implementation/integrations",
    fr: makeFr({
      ...IMPL_FR_OVERRIDES["integrations"],
      eyebrow: "Implémentation IA · Module 3",
      title: "Intégrer l’IA à vos outils existants, sans tout refaire",
      answer:
        "Nous relions l’IA aux outils que vos équipes utilisent déjà : Slack, Teams, Notion, Airtable, Google Workspace et vos mails. Chaque connexion est documentée, n’accède qu’à ce qui est nécessaire, reprend après une erreur et plafonne sa dépense. Un outil de plus se relie ensuite sans tout refaire. Sur devis écrit.",
      metaSeo: {
        title: "Intégrer l’IA à vos outils, sans tout refaire · Axion-IA.com",
        description:
          "Slack, Teams, Notion, Airtable, Google Workspace, mail : nous y relions l’IA. Reprise sur erreur, plafond de coût par flux, accès limité. Sur devis écrit.",
      },
    }),
    en: makeEn({
      eyebrow: "AI implementation · Module 3",
      title: "AI + existing tools integrations",
      answer:
        "AI connectors to your tools: Slack, Teams, Notion, Airtable, Google Workspace, mail. Clean APIs, monitoring, rate limit and per-usage cost management.",
    }),
  },
  {
    slug: "no-code",
    pathFr: "/implementation/no-code",
    pathEn: "/implementation/no-code",
    fr: makeFr({
      ...IMPL_FR_OVERRIDES["no-code"],
      eyebrow: "Implémentation IA · Module 3 · Sur demande",
      title: "Ajouter l’IA à vos automatisations Make, Zapier ou n8n",
      answer:
        "Si votre équipe automatise déjà avec Make, Zapier, n8n, Bubble ou Airtable, nous y ajoutons l’IA proprement, sans tout reconstruire. Vous récupérez des scénarios documentés, des noms clairs et la main sur vos automatisations. C’est une prestation sur demande : par défaut, nous construisons sur mesure. Sur devis écrit.",
      metaSeo: {
        title: "Ajouter l’IA à vos scénarios Make ou Zapier · Axion-IA.com",
        description:
          "Votre équipe automatise déjà avec Make, Zapier ou n8n ? Nous y ajoutons l’IA proprement : scénarios documentés, vous gardez la main. Sur devis.",
      },
    }),
    en: makeEn({
      eyebrow: "Implémentation IA · Module 3 · Sur demande",
      title: "IA dans vos outils no-code existants",
      answer:
        "Sur demande client uniquement : si votre équipe utilise déjà n8n, Make, Zapier, Bubble ou Airtable, nous y intégrons l'IA proprement. Vous récupérez des scénarios documentés, un nommage clair et la main sur vos automatisations. Notre approche par défaut reste le code custom (souveraineté des données, zéro lock-in éditeur, coûts maîtrisés à l'échelle). Voir notre position sur le sujet en FAQ globale.",
    }),
  },
];

export function getImplementation(slug: ImplementationSlug): ImplementationContent {
  const found = IMPLEMENTATIONS.find((i) => i.slug === slug);
  if (!found) throw new Error(`Unknown implementation slug: ${slug}`);
  return found;
}

/**
 * Tronque proprement une meta description à ≤155 caractères (best practice SEO
 * 2026 : Google rend ~155-160 car desktop). Coupe à une frontière de phrase si
 * possible, sinon au dernier mot — jamais au milieu d'un mot, sans ponctuation
 * orpheline. Remplace l'ancien `answer.slice(0, 160)` (coupe brute > 155).
 */
function clampMeta(text: string, max = 155): string {
  if (text.length <= max) return text;
  const window = text.slice(0, max + 1);
  // Frontière de phrase (. ! ?) la plus tardive qui tient dans la fenêtre.
  let sentenceEnd = -1;
  const re = /[.!?](?=\s|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(window)) !== null) {
    if (m.index <= max && m.index >= 80) sentenceEnd = m.index;
  }
  if (sentenceEnd >= 0) return text.slice(0, sentenceEnd + 1).trim();
  // Sinon : dernier espace, ponctuation orpheline retirée.
  let cut = text.lastIndexOf(" ", max);
  if (cut < 80) cut = max;
  let out = text
    .slice(0, cut)
    .replace(/[\s,;:.\-–—(«"']+$/u, "")
    .trim();
  while (out.length > max) {
    const sp = out.lastIndexOf(" ");
    out = (sp > 80 ? out.slice(0, sp) : out.slice(0, max))
      .replace(/[\s,;:.\-–—(«"']+$/u, "")
      .trim();
  }
  return out;
}

function makeFr(args: {
  eyebrow: string;
  title: string;
  answer: string;
  // SEO méta V5a : titre et description rendus propres à la page. La description n'est
  // PAS repassée par clampMeta (buildProductMetadata borne déjà à 158). Sans `metaSeo`,
  // comportement historique inchangé.
  metaSeo?: { title: string; description: string };
  // Overrides FR par sous-page (dé-duplication 2026-06-02). Si absents, on
  // retombe sur les valeurs partagées ci-dessous. EN garde les défauts
  // (non live, 301→FR ; traduction prévue dans plusieurs mois).
  benefits?: PageCopy["benefits"];
  processSteps?: PageCopy["processSteps"];
  metrics?: PageCopy["metrics"];
  faqs?: PageCopy["faqs"];
  maturityIntro?: string;
  ctaBlockTitle?: string;
  ctaBlockDescription?: string;
  why?: PageCopy["why"];
}): PageCopy {
  return {
    eyebrow: args.eyebrow,
    title: args.title,
    answer: args.answer,
    ctaPrimary: "Décrire mon besoin",
    ctaSecondary: "Voir les cas concrets",
    benefitsTitle: "Ce que vous obtenez",
    benefits: args.benefits ?? [
      {
        title: "Spécification chiffrée",
        description: "Périmètre, jalons et budget fermés par écrit avant tout démarrage.",
      },
      {
        title: "Une solution qui tourne",
        description: "Mise en production progressive, testée sur vos cas réels.",
      },
      {
        title: "Hand-off documenté",
        description: "Code, documentation et runbook remis à la livraison.",
      },
    ],
    processTitle: "Comment ça se déroule",
    processSteps: args.processSteps ?? [
      { title: "Cadrage", description: "1 sprint de cadrage technique + budget chiffré." },
      { title: "Build", description: "Sprints itératifs avec démo et validation." },
      { title: "Déploiement", description: "Mise en production progressive, tests utilisateurs." },
    ],
    // « Repères chiffrés » et non « Résultats observés » : ces chiffres sont des
    // ordres de grandeur de LIVRAISON (délais, couverture, périmètre), pas des
    // performances constatées chez des clients. Ne pas y réintroduire de gain de
    // productivité chiffré — les CGV posent une obligation de moyens.
    metricsTitle: "Repères chiffrés",
    metrics: args.metrics ?? [
      { number: "4-12", suffix: "sem", label: "Délai de livraison" },
      { number: "100", suffix: "%", label: "Livrables documentés" },
    ],
    faqTitle: "Questions fréquentes",
    faqs: args.faqs ?? [
      {
        id: "fit",
        question: "Comment savoir si c'est adapté à mon entreprise ?",
        answer:
          "Démarrez par un audit (Module 2) ou une formation collective (Module 1) pour cadrer le besoin.",
      },
      {
        id: "tech",
        question: "Quelle stack technique ?",
        answer:
          "Mix de modèles open-source et propriétaires selon le cas (Llama, Mistral, GPT-4, Claude). Choix justifié dans le devis.",
      },
      {
        id: "data",
        question: "Mes données sont-elles partagées ?",
        answer:
          "Non. Hébergement UE par défaut. Modèles fine-tuned hébergés chez vous ou sur infra dédiée si requis.",
      },
    ],
    ctaBlockTitle: args.ctaBlockTitle ?? "Prête à industrialiser un usage IA ?",
    ctaBlockDescription:
      args.ctaBlockDescription ??
      "Demandez un devis : nous vous adressons une spécification chiffrée du projet.",
    maturity: {
      eyebrow: "Pour qui ça marche",
      title: "Trois niveaux de maturité technique",
      intro:
        args.maturityIntro ??
        "L'implémentation s'adapte à l'état de votre stack et de vos équipes. On part de votre point de départ, pas d'un état idéal théorique.",
      levels: [
        {
          rank: 1,
          name: "Découverte",
          description:
            "Aucune intégration IA en production. On part de zéro sur un premier périmètre restreint : à l'arrivée, un cas qui tourne pour de vrai, sa documentation et la prise en main par vos équipes.",
        },
        {
          rank: 2,
          name: "En cours",
          description:
            "Premiers POC ou outils SaaS IA isolés. On industrialise l'existant et on le connecte au reste de votre stack (CRM, ERP, entrepôt de données) : un flux stable, monitoré, dont vous gardez le code et les clés.",
        },
        {
          rank: 3,
          name: "Avancée",
          description:
            "IA en production sur plusieurs cas. On intervient sur les sujets complexes (RAG custom, agents, fine-tuning ciblé) et on transmet : documentation d'exploitation, procédures de mise à jour, passation à vos équipes.",
        },
      ],
    },
    ...(args.why ? { why: args.why } : {}),
    metaSeo: args.metaSeo ?? {
      title: `${args.title} · Implémentation IA · Axion-IA.com`,
      description: clampMeta(args.answer, 155),
    },
  };
}

function makeEn(args: { eyebrow: string; title: string; answer: string }): PageCopy {
  return {
    eyebrow: args.eyebrow,
    title: args.title,
    answer: args.answer,
    ctaPrimary: "Request a quote",
    ctaSecondary: "See case studies",
    benefitsTitle: "What you get",
    benefits: [
      {
        title: "Costed spec",
        description: "Scope, milestones, fixed budgets before any kick-off.",
      },
      {
        title: "Guided implementation",
        description: "Short sprints, weekly demos, continuous validation.",
      },
      {
        title: "Documented hand-off",
        description: "Code, docs and runbook handed over at delivery.",
      },
    ],
    processTitle: "How it runs",
    processSteps: [
      { title: "Framing", description: "1 framing sprint + costed budget." },
      { title: "Build", description: "Iterative sprints with demos and validation." },
      { title: "Deployment", description: "Gradual rollout, user tests." },
    ],
    metricsTitle: "Observed results",
    metrics: [
      { number: "4-12", suffix: "wk", label: "Delivery window" },
      { number: "+40", suffix: "%", label: "Average productivity" },
    ],
    faqTitle: "Frequently asked",
    faqs: [
      {
        id: "fit",
        question: "How do I know this fits my company?",
        answer: "Start with an audit (Module 2) or a group training (Module 1) to frame the need.",
      },
      {
        id: "tech",
        question: "What tech stack?",
        answer:
          "Mix of open-source and proprietary models depending on the case (Llama, Mistral, GPT-4, Claude). Choices justified in the quote.",
      },
      {
        id: "data",
        question: "Is my data shared?",
        answer:
          "No. EU hosting by default. Fine-tuned models hosted with you or on dedicated infra if required.",
      },
    ],
    ctaBlockTitle: "Ready to industrialize an AI use case?",
    ctaBlockDescription: "Request a quote: we send you a costed project specification.",
    maturity: {
      eyebrow: "Who it works for",
      title: "Three technical maturity levels",
      intro:
        "Implementation adapts to your stack and your team — we start from where you are, not from an idealised end state.",
      levels: [
        {
          rank: 1,
          name: "Discovery",
          description:
            "No AI integration in production. We start from zero and deploy a quick-win first — proof of value in 4-6 weeks.",
        },
        {
          rank: 2,
          name: "In progress",
          description:
            "Early POCs or isolated AI SaaS tools. We industrialise and connect to the rest of your stack (CRM, ERP, data warehouse).",
        },
        {
          rank: 3,
          name: "Advanced",
          description:
            "AI in production on several cases. We bring expertise on complex topics (custom RAG, agents, targeted fine-tuning).",
        },
      ],
    },
    metaSeo: {
      title: `${args.title} · AI implementation · Axion-IA.com`,
      description: clampMeta(args.answer, 155),
    },
  };
}
