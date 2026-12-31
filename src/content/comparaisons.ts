// Comparison articles — Sprint 14 fixtures, replaced by Prisma in Sprint 15.
// Honest decision tables, no FUD, no vendor complacency.

/** Paire FR/EN pour les champs structurés enrichis. */
export interface ComparisonI18n {
  fr: string;
  en: string;
}
/** Ligne du tableau comparatif : un critère, sa valeur pour chaque option. */
export interface ComparisonCriterion {
  label: ComparisonI18n;
  optionA: ComparisonI18n;
  optionB: ComparisonI18n;
}
/** Carte « quand choisir quoi » : une condition → une recommandation. */
export interface ComparisonVerdict {
  when: ComparisonI18n;
  choose: ComparisonI18n;
}
/** Question/réponse People-Also-Ask du comparatif (→ FAQPage). */
export interface ComparisonFaqItem {
  question: ComparisonI18n;
  answer: ComparisonI18n;
}

export interface Comparison {
  slug: string;
  /** SEO (V5b, FR) — optionnels : la page retombe sur son gabarit sans eux. */
  titreMeta?: string;
  descriptionMeta?: string;
  reponseDirecte?: string;
  fr: { title: string; excerpt: string; body: string };
  en: { title: string; excerpt: string; body: string };
  // Refonte templates 2026-06-22 — champs structurés (rendu « parfait » :
  // answer-first + tableau comparatif + verdicts spécifiques + FAQPage).
  // Optionnels : un comparatif sans ces champs retombe sur le rendu prose simple.
  updatedAt?: string;
  optionA?: ComparisonI18n;
  optionB?: ComparisonI18n;
  directAnswer?: ComparisonI18n;
  criteria?: ReadonlyArray<ComparisonCriterion>;
  verdicts?: ReadonlyArray<ComparisonVerdict>;
  faq?: ReadonlyArray<ComparisonFaqItem>;
}

export const COMPARISONS: ReadonlyArray<Comparison> = [
  {
    slug: "cabinet-ia-vs-saas-generique",
    titreMeta: "IA toute prête ou sur mesure : que choisir ? · Axion-IA.com",
    descriptionMeta:
      "Un outil IA tout prêt couvre les besoins courants : rédiger, résumer, traduire. Une IA sur mesure se justifie pour vos documents et vos outils.",
    reponseDirecte:
      "Commencez par un outil IA tout prêt (ChatGPT, Copilot, Gemini) : il couvre l’essentiel des besoins courants, comme rédiger, résumer ou traduire. Passez à une IA sur mesure seulement quand un besoin propre à votre métier le justifie : travailler avec vos documents, vos outils et vos façons de faire.",
    fr: {
      title: "IA toute prête ou IA sur mesure : que choisir ?",
      excerpt:
        "Le SaaS IA générique couvre l'essentiel des besoins standards. Un accompagnement sur mesure répond aux besoins spécifiques au métier.",
      body: "Le SaaS IA générique (ChatGPT Enterprise, Microsoft Copilot, Gemini for Workspace) couvre l'essentiel des besoins productivité standards : rédaction, résumés, traduction, analyse de documents génériques. Ces logiciels se paient en général par un abonnement mensuel par utilisateur. Une entreprise française de l'IA comme Axion-IA.com adresse les besoins spécifiques métier non couverts : intégration aux process internes, RAG sur documents propriétaires, agents adaptés à votre stack outil. Le budget est ponctuel, sur devis après un échange. Règle simple : commencez par le SaaS générique, passez à un accompagnement sur mesure quand un besoin propre à votre métier le justifie.",
    },
    en: {
      title: "AI consultancy vs generic SaaS: when to pick what?",
      excerpt:
        "Generic AI SaaS covers most standard needs. Consultancy addresses the domain-specific ones.",
      body: "Generic AI SaaS (ChatGPT Enterprise, Microsoft Copilot, Gemini for Workspace) covers most standard productivity needs: writing, summaries, translation, generic document analysis. These tools are usually paid for through a monthly subscription per user. A French AI company like Axion-IA.com addresses the domain-specific needs not covered: internal process integration, RAG on proprietary documents, agents adapted to your tool stack. The budget is one-off, quoted after a conversation. Simple rule: start with generic SaaS, move to consultancy when a need specific to your business justifies it.",
    },
  },
  {
    slug: "fine-tuning-vs-rag",
    titreMeta: "IA qui lit vos documents ou IA réentraînée ? · Axion-IA.com",
    descriptionMeta:
      "Pour qu’une IA réponde avec vos documents, le plus courant est de la leur faire lire (le « RAG »). Réentraîner un modèle est rarement nécessaire.",
    reponseDirecte:
      "Pour qu’une IA réponde avec vos propres documents, la solution la plus courante est de la faire les lire au moment de répondre (le « RAG ») : c’est plus rapide à mettre en place et facile à mettre à jour. Réentraîner un modèle sur vos données ne se justifie que dans des cas précis, détaillés plus bas.",
    fr: {
      title: "IA qui lit vos documents ou IA réentraînée : que choisir ?",
      excerpt:
        "Le RAG couvre la plupart des cas. Le fine-tuning ne se justifie que dans des cas précis, par exemple avec des exemples métier de l'ordre de dix mille ou plus.",
      body: "Le RAG (Retrieval-Augmented Generation) ancre les réponses IA sur vos documents via recherche vectorielle. Avantages : mise en place plus légère et moins coûteuse, mises à jour instantanées. Couvre la plupart des besoins B2B. Le fine-tuning spécialise un modèle sur vos données. Avantages : latence ultra-faible, style propriétaire, fonctionne offline. Inconvénients : un chantier plus long et plus coûteux, drift de qualité au fil des évolutions du modèle de base, mises à jour douloureuses. Règle : choisir le fine-tuning UNIQUEMENT dans l'un de ces cas : (1) un volume de données métier de l'ordre de dix mille exemples ou plus, (2) une réponse attendue en une centaine de millisecondes environ, (3) des contraintes de souveraineté empêchant l'usage d'une API externe.",
    },
    en: {
      title: "Fine-tuning vs RAG: the technical decision in 2026",
      excerpt:
        "RAG covers most cases. Fine-tuning is only justified in specific ones, for example with domain examples in the order of ten thousand or more.",
      body: "RAG (Retrieval-Augmented Generation) grounds AI answers on your documents via vector search. Pros: lighter and cheaper to set up, instant updates. Covers most B2B needs. Fine-tuning specialises a model on your data. Pros: ultra-low latency, proprietary style, works offline. Cons: a longer and more expensive build, quality drift as base model evolves, painful updates. Rule: choose fine-tuning ONLY in one of these cases: (1) domain data in the order of ten thousand examples or more, (2) answers expected within roughly a hundred milliseconds, (3) sovereignty constraints preventing external API usage.",
    },
  },
  {
    slug: "internalisation-vs-externalisation",
    titreMeta: "Internaliser ou externaliser l’IA ? · Axion-IA.com",
    descriptionMeta:
      "Confier vos projets IA à un prestataire ou recruter une équipe interne ? Cela dépend de la régularité de vos projets et de la clarté de votre plan.",
    reponseDirecte:
      "Pour faire de l’IA dans votre entreprise, deux voies : confier vos projets à un prestataire ou recruter une équipe interne. Le prestataire convient tant que vos projets sont occasionnels ; une équipe interne se justifie quand vos besoins sont réguliers et planifiés sur la durée. Sans plan clair, la souplesse d’un prestataire l’emporte.",
    fr: {
      title: "Internaliser ou externaliser l’IA : que choisir ?",
      excerpt:
        "Externaliser tant que vos projets sont peu nombreux dans l'année. Recruter quand ils se suivent toute l'année, avec un plan clair.",
      body: "Avec quelques projets d'IA par an, externaliser via un cabinet est en général le choix le plus simple : pas de coût fixe RH (le salaire d'un spécialiste à l'année), accès à plusieurs spécialisations (LLM, vision, RAG, agents), démarrage rapide. Quand les projets deviennent plus fréquents sans remplir l'année, mixer : un référent IA en interne pilotant des cabinets externes au cas par cas. Avec plusieurs projets toute l'année et une roadmap de plus de 12 mois, recruter une équipe interne se justifie. Critère décisif : la prédictibilité du backlog. Sans roadmap claire à 6 mois, la flexibilité du cabinet bat l'équipe interne, même quand les projets sont nombreux.",
    },
    en: {
      title: "In-house or outsourced AI: which should you choose?",
      excerpt:
        "Outsource while you only have a few projects a year. Hire when they run all year, with a clear roadmap.",
      body: "With a few AI projects a year, outsourcing via a consultancy is usually the simplest choice: no fixed HR cost (a specialist's yearly salary), access to multiple specialisations (LLM, vision, RAG, agents), fast start. When projects become more frequent without filling the year, mix: one internal AI lead steering external consultancies case by case. With several projects all year round and a roadmap of more than 12 months, hiring an internal team makes sense. Decisive criterion: backlog predictability. Without a clear 6-month roadmap, consultancy flexibility beats the internal team, even when projects are numerous.",
    },
  },
];

/**
 * Refonte templates 2026-06-22 — données structurées par comparatif
 * (restructuration FIDÈLE des body existants, zéro chiffre inventé). Fusionnées
 * dans `getComparison` pour ne pas alourdir le tableau `COMPARISONS` de base.
 */
type ComparisonEnrichment = Pick<
  Comparison,
  "updatedAt" | "optionA" | "optionB" | "directAnswer" | "criteria" | "verdicts" | "faq"
>;

const ENRICHED: Record<string, ComparisonEnrichment> = {
  "cabinet-ia-vs-saas-generique": {
    updatedAt: "2026-06-22",
    optionA: { fr: "Cabinet IA", en: "AI consultancy" },
    optionB: { fr: "SaaS générique", en: "Generic SaaS" },
    directAnswer: {
      fr: "Commencez par le SaaS IA générique, qui couvre l'essentiel des besoins productivité standards, avec un abonnement mensuel par utilisateur ; passez à un accompagnement sur mesure uniquement quand un besoin propre à votre métier le justifie.",
      en: "Start with generic AI SaaS, which covers most standard productivity needs, for a monthly subscription per user; move to tailor-made support only when a need specific to your business justifies it.",
    },
    criteria: [
      {
        label: { fr: "Couverture des besoins", en: "Needs coverage" },
        optionA: {
          fr: "Besoins spécifiques métier non couverts par le SaaS",
          en: "Domain-specific needs not covered by SaaS",
        },
        optionB: {
          fr: "L'essentiel des besoins productivité standards",
          en: "Most standard productivity needs",
        },
      },
      {
        label: { fr: "Coût", en: "Cost" },
        optionA: {
          fr: "Budget ponctuel, sur devis après un échange",
          en: "One-off budget, quoted after a conversation",
        },
        optionB: {
          fr: "Abonnement mensuel par utilisateur",
          en: "Monthly subscription per user",
        },
      },
      {
        label: { fr: "Cas d'usage", en: "Use cases" },
        optionA: {
          fr: "Intégration aux process, RAG sur documents propriétaires, agents adaptés à votre stack",
          en: "Process integration, RAG on proprietary documents, agents adapted to your stack",
        },
        optionB: {
          fr: "Rédaction, résumés, traduction, analyse de documents génériques",
          en: "Writing, summaries, translation, generic document analysis",
        },
      },
      {
        label: { fr: "Modèle de facturation", en: "Billing model" },
        optionA: { fr: "Ponctuel par projet", en: "One-off per project" },
        optionB: {
          fr: "Récurrent, tant que les comptes restent ouverts",
          en: "Recurring, for as long as the accounts stay open",
        },
      },
      {
        label: { fr: "Retour attendu", en: "Expected return" },
        optionA: {
          fr: "À estimer avant de lancer le projet",
          en: "To be estimated before the project starts",
        },
        optionB: {
          fr: "À juger à l'usage, sur vos tâches courantes",
          en: "To be judged in use, on your everyday tasks",
        },
      },
      {
        label: { fr: "Exemples", en: "Examples" },
        optionA: {
          fr: "Axion-IA.com, entreprise française de l'IA",
          en: "Axion-IA.com, a French company for AI in business",
        },
        optionB: {
          fr: "ChatGPT Enterprise, Microsoft Copilot, Gemini for Workspace",
          en: "ChatGPT Enterprise, Microsoft Copilot, Gemini for Workspace",
        },
      },
    ],
    verdicts: [
      {
        when: {
          fr: "Vos besoins sont des tâches productivité standards (rédaction, résumés, traduction, analyse de documents génériques)",
          en: "Your needs are standard productivity tasks (writing, summaries, translation, generic document analysis)",
        },
        choose: {
          fr: "Le SaaS IA générique, en abonnement mensuel par utilisateur, qui couvre l'essentiel de ces besoins",
          en: "Generic AI SaaS, on a monthly per-user subscription, which covers most of these needs",
        },
      },
      {
        when: {
          fr: "Un besoin propre à votre métier justifie un projet à part",
          en: "A need specific to your business justifies a project of its own",
        },
        choose: {
          fr: "Un accompagnement sur mesure : un projet ponctuel, sur devis après un échange",
          en: "Tailor-made support: a one-off project, quoted after a conversation",
        },
      },
      {
        when: {
          fr: "Vous démarrez et n'avez pas encore identifié de besoin spécifique à votre métier",
          en: "You are starting out and have not yet identified a need specific to your business",
        },
        choose: {
          fr: "Commencez par le SaaS générique, puis faites appel au cabinet quand un besoin propre à votre métier le justifie",
          en: "Start with generic SaaS, then call on a consultancy when a need specific to your business justifies it",
        },
      },
    ],
    faq: [
      {
        question: {
          fr: "Un SaaS IA générique suffit-il pour mon entreprise ?",
          en: "Is a generic AI SaaS enough for my company?",
        },
        answer: {
          fr: "Il suffit pour les besoins productivité standards, qu'il couvre en grande partie (rédaction, résumés, traduction, analyse de documents génériques), avec un abonnement mensuel par utilisateur. Il ne couvre pas les besoins spécifiques métier comme l'intégration à vos process internes ou le RAG sur vos documents propriétaires.",
          en: "It is enough for standard productivity needs, which it covers for the most part (writing, summaries, translation, generic document analysis), for a monthly subscription per user. It does not cover the domain-specific needs such as integration with your internal processes or RAG on your proprietary documents.",
        },
      },
      {
        question: {
          fr: "Quand passer d'un SaaS générique à un cabinet IA ?",
          en: "When should you move from a generic SaaS to an AI consultancy?",
        },
        answer: {
          fr: "La règle simple : commencez par le SaaS générique et faites appel à un cabinet quand un besoin propre à votre métier le justifie, par exemple des agents adaptés à votre stack outil ou l'intégration à vos process internes.",
          en: "The simple rule: start with generic SaaS and call on a consultancy when a need specific to your business justifies it, for example agents adapted to your tool stack or integration with your internal processes.",
        },
      },
      {
        question: {
          fr: "Combien coûte un projet d'IA sur mesure ?",
          en: "How much does a tailor-made AI project cost?",
        },
        answer: {
          fr: "Un projet sur mesure est un budget ponctuel, sur devis après un échange. Un SaaS générique se paie par un abonnement mensuel par utilisateur.",
          en: "A tailor-made project is a one-off budget, quoted after a conversation. A generic SaaS is paid for through a monthly subscription per user.",
        },
      },
      {
        question: {
          fr: "Cabinet IA et SaaS générique sont-ils complémentaires ?",
          en: "Are an AI consultancy and a generic SaaS complementary?",
        },
        answer: {
          fr: "Oui : le SaaS générique couvre l'essentiel des besoins productivité standards, tandis que le cabinet adresse les besoins spécifiques métier non couverts, comme le RAG sur documents propriétaires ou les agents adaptés à votre stack outil.",
          en: "Yes: the generic SaaS covers most standard productivity needs, while the consultancy addresses the domain-specific needs not covered, such as RAG on proprietary documents or agents adapted to your tool stack.",
        },
      },
    ],
  },
  "fine-tuning-vs-rag": {
    updatedAt: "2026-06-22",
    optionA: { fr: "Fine-tuning", en: "Fine-tuning" },
    optionB: { fr: "RAG", en: "RAG" },
    directAnswer: {
      fr: "Optez pour le RAG par défaut : il couvre la plupart des besoins B2B, se met en place plus vite et coûte moins cher, avec des mises à jour instantanées. Ne choisissez le fine-tuning que si vos données métier sont de l'ordre de dix mille exemples ou plus, si la réponse doit arriver en une centaine de millisecondes environ, ou si des contraintes de souveraineté interdisent toute API externe.",
      en: "Default to RAG: it covers most B2B needs, is quicker and cheaper to set up, with instant updates. Only choose fine-tuning if your domain data is in the order of ten thousand examples or more, answers must arrive within roughly a hundred milliseconds, or sovereignty constraints rule out any external API.",
    },
    criteria: [
      {
        label: { fr: "Coût", en: "Cost" },
        optionA: {
          fr: "Plus élevé, sur devis après un échange",
          en: "Higher, quoted after a conversation",
        },
        optionB: {
          fr: "Plus bas, sur devis après un échange",
          en: "Lower, quoted after a conversation",
        },
      },
      {
        label: { fr: "Délai de déploiement", en: "Deployment time" },
        optionA: { fr: "Chantier long", en: "Long build" },
        optionB: { fr: "Mise en place plus légère", en: "Lighter set-up" },
      },
      {
        label: { fr: "Mises à jour", en: "Updates" },
        optionA: { fr: "Douloureuses, drift de qualité", en: "Painful, quality drift" },
        optionB: { fr: "Instantanées", en: "Instant" },
      },
      {
        label: { fr: "Couverture besoins B2B", en: "B2B needs coverage" },
        optionA: { fr: "Cas spécifiques uniquement", en: "Specific cases only" },
        optionB: { fr: "La plupart des besoins", en: "Most needs" },
      },
      {
        label: { fr: "Atouts clés", en: "Key strengths" },
        optionA: {
          fr: "Latence ultra-faible, style propriétaire, offline",
          en: "Ultra-low latency, proprietary style, offline",
        },
        optionB: {
          fr: "Ancrage sur vos documents (recherche vectorielle)",
          en: "Grounded on your documents (vector search)",
        },
      },
      {
        label: { fr: "Seuil de bascule", en: "Switch threshold" },
        optionA: {
          fr: "Très grand volume d'exemples, réponse quasi instantanée ou souveraineté",
          en: "Very large example set, near-instant answers or sovereignty",
        },
        optionB: { fr: "Choix par défaut", en: "Default choice" },
      },
    ],
    verdicts: [
      {
        when: {
          fr: "Vous démarrez un projet IA B2B ancré sur vos documents, budget et délai serrés, contenus qui évoluent souvent",
          en: "You are starting a B2B AI project grounded on your documents, tight budget and timeline, frequently changing content",
        },
        choose: {
          fr: "RAG — mise en place plus légère et moins coûteuse, mises à jour instantanées, couvre la plupart des besoins B2B",
          en: "RAG — lighter and cheaper set-up, instant updates, covers most B2B needs",
        },
      },
      {
        when: {
          fr: "Vous avez des exemples métier de l'ordre de dix mille ou plus ET besoin d'une réponse en une centaine de millisecondes environ ou d'un fonctionnement offline",
          en: "You have domain examples in the order of ten thousand or more AND need answers within roughly a hundred milliseconds or offline operation",
        },
        choose: {
          fr: "Fine-tuning — latence ultra-faible et style propriétaire peuvent justifier un chantier plus long et plus coûteux",
          en: "Fine-tuning — ultra-low latency and proprietary style can justify a longer and more expensive build",
        },
      },
      {
        when: {
          fr: "Des contraintes de souveraineté vous empêchent d'utiliser une API externe",
          en: "Sovereignty constraints prevent you from using an external API",
        },
        choose: {
          fr: "Fine-tuning — il fonctionne offline, à l'inverse d'un RAG dépendant d'API externes",
          en: "Fine-tuning — it works offline, unlike a RAG reliant on external APIs",
        },
      },
    ],
    faq: [
      {
        question: {
          fr: "RAG ou fine-tuning : que choisir par défaut ?",
          en: "RAG or fine-tuning: which should be the default choice?",
        },
        answer: {
          fr: "Le RAG est le choix par défaut : il couvre la plupart des besoins B2B, se met en place avec moins de travail préparatoire et à moindre coût, et offre des mises à jour instantanées. Réservez le fine-tuning aux cas qui remplissent au moins un des trois critères de bascule.",
          en: "RAG is the default choice: it covers most B2B needs, needs less preparatory work and costs less, and offers instant updates. Reserve fine-tuning for cases meeting at least one of the three switch criteria.",
        },
      },
      {
        question: {
          fr: "Combien coûte le fine-tuning par rapport au RAG ?",
          en: "How much does fine-tuning cost compared to RAG?",
        },
        answer: {
          fr: "Le fine-tuning demande un chantier plus long et plus coûteux ; le RAG, une mise en place plus légère et moins coûteuse. Les deux se chiffrent sur devis, après un échange. Cet écart de coût et de durée explique pourquoi le RAG reste le point de départ recommandé.",
          en: "Fine-tuning takes a longer and more expensive build; RAG a lighter and cheaper set-up. Both are quoted after a conversation. This cost and timeline gap is why RAG remains the recommended starting point.",
        },
      },
      {
        question: {
          fr: "Quand le fine-tuning est-il réellement justifié ?",
          en: "When is fine-tuning actually justified?",
        },
        answer: {
          fr: "Uniquement si l'un des trois critères est rempli : des données métier de l'ordre de dix mille exemples ou plus, une réponse attendue en une centaine de millisecondes environ, ou des contraintes de souveraineté empêchant l'usage d'une API externe. En dehors de ces cas, le RAG suffit.",
          en: "Only if one of three criteria is met: domain data in the order of ten thousand examples or more, answers expected within roughly a hundred milliseconds, or sovereignty constraints preventing external API usage. Outside these cases, RAG is sufficient.",
        },
      },
      {
        question: {
          fr: "Le fine-tuning se dégrade-t-il dans le temps ?",
          en: "Does fine-tuning degrade over time?",
        },
        answer: {
          fr: "Oui : le fine-tuning subit un drift de qualité au fil des évolutions du modèle de base, et ses mises à jour sont douloureuses. Le RAG, lui, met à jour ses réponses instantanément en réindexant vos documents.",
          en: "Yes: fine-tuning suffers quality drift as the base model evolves, and its updates are painful. RAG, by contrast, updates its answers instantly by re-indexing your documents.",
        },
      },
    ],
  },
  "internalisation-vs-externalisation": {
    updatedAt: "2026-06-22",
    optionA: { fr: "Internalisation", en: "In-house" },
    optionB: { fr: "Externalisation", en: "Outsourcing" },
    directAnswer: {
      fr: "Avec quelques projets d'IA par an, externalisez via un cabinet ; avec plusieurs projets toute l'année et une roadmap de plus de 12 mois, une équipe interne se justifie. Entre les deux, un référent interne pilote des cabinets. Critère décisif : sans roadmap claire à 6 mois, la flexibilité du cabinet l'emporte, même quand les projets sont nombreux.",
      en: "With a few AI projects a year, outsource to a consultancy; with several projects all year round and a roadmap of more than 12 months, an internal team makes sense. In between, one internal lead steers consultancies. Decisive criterion: without a clear 6-month roadmap, consultancy flexibility wins, even when projects are numerous.",
    },
    criteria: [
      {
        label: { fr: "Rythme des projets", en: "Project frequency" },
        optionA: {
          fr: "Plusieurs projets d'IA toute l'année",
          en: "Several AI projects all year round",
        },
        optionB: { fr: "Quelques projets d'IA par an", en: "A few AI projects a year" },
      },
      {
        label: { fr: "Coût fixe RH", en: "Fixed HR cost" },
        optionA: {
          fr: "Salaire d'un spécialiste à l'année, charges comprises",
          en: "A specialist's yearly salary, employer costs included",
        },
        optionB: { fr: "Aucun coût fixe RH", en: "No fixed HR cost" },
      },
      {
        label: { fr: "Démarrage", en: "Start-up time" },
        optionA: { fr: "Recrutement d'une équipe", en: "Hiring a team" },
        optionB: { fr: "Démarrage rapide", en: "Fast start" },
      },
      {
        label: { fr: "Couverture des spécialisations", en: "Specialisation coverage" },
        optionA: { fr: "Limitée à l'équipe recrutée", en: "Limited to the hired team" },
        optionB: {
          fr: "Plusieurs spé. (LLM, vision, RAG, agents)",
          en: "Multiple (LLM, vision, RAG, agents)",
        },
      },
      {
        label: { fr: "Condition roadmap", en: "Roadmap condition" },
        optionA: {
          fr: "Roadmap supérieure à 12 mois requise",
          en: "12-month-plus roadmap required",
        },
        optionB: { fr: "Flexible sans roadmap à 6 mois", en: "Flexible without 6-month roadmap" },
      },
      {
        label: { fr: "Cas d'usage idéal", en: "Ideal use case" },
        optionA: {
          fr: "Backlog prédictible, volume élevé",
          en: "Predictable backlog, high volume",
        },
        optionB: { fr: "Backlog incertain, volume faible", en: "Uncertain backlog, low volume" },
      },
    ],
    verdicts: [
      {
        when: {
          fr: "Vos projets IA se suivent toute l'année avec une roadmap claire à plus de 12 mois",
          en: "Your AI projects run all year with a clear roadmap beyond 12 months",
        },
        choose: {
          fr: "Internalisation : recrutez une équipe interne",
          en: "Internalisation: hire an internal team",
        },
      },
      {
        when: {
          fr: "Vous n'avez que quelques projets IA par an, ou votre backlog n'a pas de roadmap claire à 6 mois",
          en: "You only have a few AI projects a year, or your backlog lacks a clear 6-month roadmap",
        },
        choose: {
          fr: "Externalisation : la flexibilité d'un cabinet est alors le choix le plus sûr",
          en: "Outsourcing: the flexibility of a consultancy is then the safer choice",
        },
      },
      {
        when: {
          fr: "Vos projets IA deviennent fréquents, avec un plan à 6 mois, sans encore remplir l'année",
          en: "Your AI projects are becoming frequent, with a 6-month plan, without yet filling the year",
        },
        choose: {
          fr: "Modèle mixte : un référent IA interne pilotant des cabinets au cas par cas",
          en: "Mixed model: one internal AI lead steering consultancies case by case",
        },
      },
    ],
    faq: [
      {
        question: {
          fr: "À partir de quel rythme de projets faut-il internaliser l'IA ?",
          en: "At what pace of projects should you bring AI in-house?",
        },
        answer: {
          fr: "Quand vous avez plusieurs projets d'IA toute l'année et une roadmap de plus de 12 mois, recruter une équipe interne se justifie. Avec quelques projets par an, l'externalisation via un cabinet reste en général préférable.",
          en: "When you have several AI projects all year round and a roadmap longer than 12 months, hiring an internal team makes sense. With only a few projects a year, outsourcing to a consultancy is usually the better option.",
        },
      },
      {
        question: {
          fr: "Combien coûte un data scientist en interne ?",
          en: "How much does an in-house data scientist cost?",
        },
        answer: {
          fr: "Un data scientist représente un coût fixe : le salaire d'un spécialiste à l'année, charges comprises. C'est l'une des raisons de préférer l'externalisation quand vous n'avez que quelques projets par an.",
          en: "A data scientist is a fixed cost: a specialist's yearly salary, employer costs included. That is one reason to prefer outsourcing when you only have a few projects a year.",
        },
      },
      {
        question: {
          fr: "Quel est le critère décisif entre internaliser et externaliser ?",
          en: "What is the decisive criterion between internalising and outsourcing?",
        },
        answer: {
          fr: "Le critère décisif est la prédictibilité du backlog. Sans roadmap claire à 6 mois, la flexibilité du cabinet bat l'équipe interne, même quand les projets sont nombreux.",
          en: "The decisive criterion is backlog predictability. Without a clear 6-month roadmap, consultancy flexibility beats the internal team, even when projects are numerous.",
        },
      },
      {
        question: {
          fr: "Existe-t-il un modèle intermédiaire entre interne et externe ?",
          en: "Is there a middle-ground model between in-house and outsourcing?",
        },
        answer: {
          fr: "Oui : quand les projets IA deviennent fréquents sans remplir l'année, le modèle mixte consiste à avoir un référent IA en interne qui pilote des cabinets externes au cas par cas.",
          en: "Yes: when AI projects become frequent without filling the year, the mixed model means having one internal AI lead who steers external consultancies case by case.",
        },
      },
    ],
  },
};

export function getComparison(slug: string): Comparison | undefined {
  const base = COMPARISONS.find((c) => c.slug === slug);
  if (!base) return undefined;
  const enrichment = ENRICHED[slug];
  return enrichment ? { ...base, ...enrichment } : base;
}

export function getAllComparisonSlugs(): string[] {
  return COMPARISONS.map((c) => c.slug);
}
