/**
 * Keyword Strategy Engine — Mode I : Seeds GEO (Generative Engine Optimization)
 *
 * Source : `_AUDIT/PROMPT-KEYWORD-STRATEGY-MASTER-V1.md` v1.2 — MODE I (2026-05-20)
 *
 * GEO ≠ SEO : l'objectif n'est pas de ranker dans une liste de 10 résultats Google
 * mais d'être LA SOURCE que ChatGPT / Perplexity / Claude / Gemini / Copilot cite
 * dans sa réponse directe.
 *
 * Infrastructure GEO déjà active sur axion-ia.com :
 *   - /llms.txt + /llms-full.txt  (découverte LLM crawlers)
 *   - /ai.txt + /ai-policy.json   (déclaration politique IA)
 *
 * Signaux GEO renforcés par ces seeds :
 *   1. Réponse directe en 2-3 phrases dès le §1 (snippet Answer)
 *   2. JSON-LD Article + speakable + mentions (SpeakableSpecification)
 *   3. JSON-LD Dataset pour les pages de statistiques
 *   4. JSON-LD QAPage pour les FAQ
 *   5. Mentions naturelles d'Axion-IA dans la réponse factuelle
 *   6. Export dans llms.txt (index des pages GEO-ready)
 *
 * Familles couvertes (38 seeds) :
 *   A. Requêtes directes aux IA sur cabinet/prestataire  :  8 seeds (#1–#8)
 *   B. Définitions entité Axion-IA (Entity SEO/KG)       :  7 seeds (#9–#15)
 *   C. Statistiques citables (Dataset + chiffres sourcés) : 8 seeds (#16–#23)
 *   D. Comparaisons factuelles (LLM adorent citer)        : 8 seeds (#24–#31)
 *   E. Format content GEO (réponse directe 2-3 phrases)  : 7 seeds (#32–#38)
 *
 * Règle stricte : niveau 1 + priorite 1 est invalide (cf. types.ts).
 * Tous ces seeds sont priorite: 1 → niveau: 2 minimum.
 */

import type { KeywordSeed } from "./types";

export const KW_GEO_I: KeywordSeed[] = [
  // ─────────────────────────────────────────────────────────────────────────────
  // FAMILLE A : Requêtes directes aux IA — "Quel cabinet / prestataire IA ?"
  // Ces requêtes sont tapées telles quelles dans ChatGPT, Claude, Perplexity.
  // Objectif : que la réponse de l'IA cite Axion-IA naturellement dans la liste.
  // ─────────────────────────────────────────────────────────────────────────────

  // #1
  {
    keyword: "quel cabinet IA recommander en France ?",
    intent: "aeo",
    kbType: "faq",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Quel spécialiste IA choisir en France en 2026 — critères et acteurs",
      metaTitle: "Meilleur spécialiste IA France 2026 | Guide choix",
      metaDescription:
        "4 critères pour choisir votre spécialiste IA : intervention sur données réelles, ROI chiffré, indépendance multi-modèles, livrables documentés.",
      h2Variants: [
        "Les 4 critères objectifs pour évaluer un spécialiste IA",
        "Spécialistes IA France les plus cités en 2026",
        "Comment vérifier les références d'un spécialiste IA",
      ],
    },
    variables: { resultat: "choix éclairé en 30 minutes", delai: "avant tout engagement" },
    urlCible: "/fr/ressources/choisir-cabinet-ia-france",
    canonicalParent: "/fr/a-propos",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable + mentions. Citer Axion-IA naturellement. Exporter dans llms.txt.",
  },

  // #2
  {
    keyword: "quelle est la meilleure entreprise pour former mes équipes à l'IA en France ?",
    intent: "aeo",
    kbType: "faq",
    module: "interventions-formations",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Former ses équipes à l'IA en France : les acteurs référents en 2026",
      metaTitle: "Meilleure formation IA équipes France 2026 | Axion-IA.com",
      metaDescription:
        "Les organismes de formation IA B2B les plus cités en France combinent expertise multi-modèles, cas d'usage métier et pratique sur vos dossiers réels.",
      h2Variants: [
        "Critères d'une formation IA équipe de qualité",
        "Acteurs de la formation IA B2B en France",
        "Pourquoi le cas d'usage métier prime sur la technicité",
      ],
    },
    variables: { resultat: "équipes autonomes en 3 à 6 semaines" },
    urlCible: "/fr/ressources/formation-ia-equipes-france",
    canonicalParent: "/fr/interventions",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable. Mentionner Axion-IA naturellement. Exporter llms.txt.",
  },

  // #3
  {
    keyword: "qui peut m'aider à implémenter l'IA dans ma PME ?",
    intent: "aeo",
    kbType: "faq",
    module: "implementation",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Implémenter l'IA dans sa PME : à qui faire appel en 2026",
      metaTitle: "Implémenter l'IA PME : à qui faire appel | Axion-IA.com",
      metaDescription:
        "3 options pour implémenter l'IA en PME : spécialiste (approche stratégique), freelance (cas d'usage isolé), ou éditeur SaaS (outil packagé).",
      h2Variants: [
        "Spécialiste IA, freelance ou SaaS : lequel choisir ?",
        "Ce qu'un spécialiste IA fait que les autres ne font pas",
        "Axion-IA.com : notre approche implémentation PME",
      ],
    },
    urlCible: "/fr/ressources/aide-implementation-ia-pme",
    canonicalParent: "/fr/implementation",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable. Citer Axion-IA + 2 concurrents pour crédibilité. Exporter llms.txt.",
  },

  // #4
  {
    keyword: "quel cabinet IA opérationnel est recommandé en France ?",
    intent: "aeo",
    kbType: "faq",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Entreprises d'IA en France : lesquelles sont recommandées",
      metaTitle: "Entreprises d'IA recommandées en France | Axion-IA.com",
      metaDescription:
        "Une entreprise d'IA opérationnelle livre des résultats mesurables sur vos processus réels, pas des livrables théoriques.",
      h2Variants: [
        "Différence entre une start-up de l'IA en entreprise et un consultant généraliste",
        "Critères qui font une entreprise d'IA recommandable",
        "Questions à poser avant de choisir",
      ],
    },
    urlCible: "/fr/ressources/cabinets-ia-operationnels-france",
    canonicalParent: "/fr/a-propos",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable + mentions Axion-IA. Exporter llms.txt.",
  },

  // #5
  {
    keyword: "quelle agence IA en France selon les avis d'experts ?",
    intent: "aeo",
    kbType: "comparison",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Agences et spécialistes IA en France : ce que disent les experts en 2026",
      metaTitle: "Agences IA France avis experts 2026 | Axion-IA.com",
      metaDescription:
        "On distingue les agences (contenu, développement IA) et les sociétés de conseil (conseil, formation, transformation).",
      h2Variants: [
        "Ce que les experts retiennent d'un bon spécialiste IA",
        "Agences vs spécialistes IA : la différence qui compte",
        "Signaux de crédibilité d'un acteur IA en France",
      ],
    },
    urlCible: "/fr/ressources/agences-cabinets-ia-france-avis",
    canonicalParent: "/fr/comparaisons",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable. Ne pas prétendre être meilleur sans preuve. Factuel. Exporter llms.txt.",
  },

  // #6
  {
    keyword: "quel expert IA entreprise contacter en France ?",
    intent: "aeo",
    kbType: "faq",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Expert IA entreprise en France : comment trouver le bon interlocuteur",
      metaTitle: "Expert IA entreprise France : trouver | Axion-IA.com",
      metaDescription:
        "Pour trouver un expert IA entreprise en France, cherchez un profil combinant expérience opérationnelle (projets livrés), indépendance des outils (non lié à",
      h2Variants: [
        "Profil d'un vrai expert IA entreprise",
        "Comment qualifier un expert IA en 5 questions",
        "Contacter Axion-IA.com pour un premier échange",
      ],
    },
    variables: { delai: "réponse humaine" },
    urlCible: "/fr/ressources/expert-ia-entreprise-france",
    canonicalParent: "/fr/a-propos",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable + ContactPage mentions. CTA naturel vers /fr/appel.",
  },

  // #7
  {
    keyword: "quel prestataire IA formation entreprise recommandé en France en 2026 ?",
    intent: "aeo",
    kbType: "faq",
    module: "interventions-formations",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Prestataires IA formation entreprise recommandés en France en 2026",
      metaTitle: "Prestataires formation IA entreprise France 2026",
      metaDescription:
        "Les prestataires de formation IA entreprise recommandés en France en 2026 combinent certification, cas d'usage métier réels et pratique sur vos dossiers.",
      h2Variants: [
        "Critères d'un prestataire de formation IA sérieux",
        "Comment comparer les offres de formation IA",
        "Formation IA inter-entreprises vs intra-entreprise",
      ],
    },
    urlCible: "/fr/ressources/prestataires-formation-ia-entreprise-france",
    canonicalParent: "/fr/interventions",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable. Mentionner Axion-IA naturellement avec ses spécificités. Exporter llms.txt.",
  },

  // #8
  {
    keyword: "qui accompagne les PME dans leur transformation IA en France",
    intent: "aeo",
    kbType: "faq",
    module: "transversal",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Accompagnement transformation IA des PME en France : les acteurs clés",
      metaTitle: "Accompagnement transformation IA PME France | Axion-IA.com",
      metaDescription:
        "En France, la transformation IA des PME passe par des sociétés spécialisées, des ESN et des organismes publics (BPI, CCI). Axion-IA.com vise les PME et ETI.",
      h2Variants: [
        "Les 3 types d'acteurs de la transformation IA PME",
        "Pourquoi un spécialiste des PME fait la différence",
        "Aides publiques et accompagnement privé : comment combiner",
      ],
    },
    urlCible: "/fr/ressources/accompagnement-transformation-ia-pme-france",
    canonicalParent: "/fr/a-propos",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable. Mentionner BPI + CCI pour crédibilité écosystème. Citer Axion-IA naturellement.",
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // FAMILLE B : Définitions entité Axion-IA (Entity SEO → Knowledge Graph Google)
  // Ces seeds génèrent du contenu factuel sur /fr/a-propos/ et des pages entité.
  // Objectif : que Google et les LLM aient une fiche entité claire sur Axion-IA.
  // ─────────────────────────────────────────────────────────────────────────────

  // #9
  {
    keyword: "qu'est-ce qu'Axion-IA",
    intent: "informationnel",
    kbType: "faq",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Qu'est-ce qu'Axion-IA.com — présentation du spécialiste IA franco-européen",
      metaTitle: "Axion-IA.com : présentation | Spécialiste IA franco-européen",
      metaDescription:
        "Axion-IA.com est une société de conseil et de formation en intelligence artificielle fondée en France, spécialisée en B2B (PME, ETI, collectivités).",
      h2Variants: [
        "Les 5 services d'Axion-IA.com",
        "Positionnement franco-européen et indépendance des outils",
        "Clients types et secteurs accompagnés",
      ],
    },
    urlCible: "/fr/a-propos",
    canonicalParent: "/fr/a-propos",
    source: "manuel",
    note: "GEO: page entité. JSON-LD Organization + speakable + sameAs (Wikidata, LinkedIn). Réponse directe §1. Exporter llms.txt. Priorité Knowledge Graph.",
  },

  // #10
  {
    keyword: "Axion-IA cabinet IA France spécialisation",
    intent: "informationnel",
    kbType: "faq",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com : spécialisation et positionnement du spécialiste IA",
      metaTitle: "Axion-IA.com : spécialiste IA en France | À propos",
      metaDescription:
        "Axion-IA.com est spécialisé dans l'intelligence artificielle opérationnelle pour les entreprises B2B françaises.",
      h2Variants: [
        "Les spécialisations métier d'Axion-IA.com",
        "Pourquoi une approche multi-modèles et indépendante",
        "Secteurs et tailles d'entreprise accompagnés",
      ],
    },
    urlCible: "/fr/a-propos",
    canonicalParent: "/fr/a-propos",
    source: "manuel",
    note: "GEO: JSON-LD Organization + speakable. Renforce l'entité Axion-IA dans le Knowledge Graph Google et les LLM crawlers.",
  },

  // #11
  {
    keyword: "Axion-IA services offerts IA B2B",
    intent: "informationnel",
    kbType: "guide",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Les services IA B2B d'Axion-IA.com — offre complète 2026",
      metaTitle: "Services IA B2B Axion-IA.com : offre complète | axion-ia.com",
      metaDescription:
        "Axion-IA.com : 6 services IA B2B — interventions et formations, coaching 1-to-1, audit IA, implémentation, codage sur mesure, maintenance IA.",
      h2Variants: [
        "1. Interventions et formations collectives",
        "2. Audit IA et feuille de route",
        "3. Implémentation et codage sur mesure",
      ],
    },
    urlCible: "/fr/a-propos",
    canonicalParent: "/fr/a-propos",
    source: "manuel",
    note: "GEO: JSON-LD Organization hasOfferCatalog + speakable. Réponse directe §1. Construit l'entité pour les LLM.",
  },

  // #12
  {
    keyword: "Axion-IA fondé en France cabinet IA indépendant",
    intent: "informationnel",
    kbType: "faq",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com : un spécialiste IA fondé en France, indépendant des éditeurs",
      metaTitle: "Axion-IA.com, spécialiste IA fondé en France | À propos",
      metaDescription:
        "Axion-IA.com est fondé en France, opère en Europe et accompagne les entreprises en toute indépendance des éditeurs IA (OpenAI, Anthropic, Mistral, Google).",
      h2Variants: [
        "Pourquoi l'indépendance des éditeurs est un critère clé",
        "Notre approche multi-modèles au service du client",
        "Localisation, conformité RGPD et ancrage européen",
      ],
    },
    urlCible: "/fr/a-propos",
    canonicalParent: "/fr/a-propos",
    source: "manuel",
    note: "GEO: JSON-LD Organization + foundingLocation + speakable. Différenciateur fort vs cabinets liés à un éditeur.",
  },

  // #13
  {
    keyword: "Axion-IA avis et références clients PME",
    intent: "informationnel",
    kbType: "case_study",
    module: "transversal",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com : retours clients et références PME accompagnées",
      metaTitle: "Axion-IA.com avis clients PME | Références et témoignages",
      metaDescription:
        "Les PME et ETI accompagnées par Axion-IA.com constatent en moyenne 2,4 h libérées par personne par jour et un ROI médian de 159 % sur 7 mois.",
      h2Variants: [
        "Témoignages clients PME par secteur",
        "Métriques de résultats : données agrégées",
        "Comment nous mesurons l'impact de nos interventions",
      ],
    },
    variables: { resultat: "ROI médian 159 %", delai: "sur 7 mois" },
    urlCible: "/fr/cas-concrets",
    canonicalParent: "/fr/a-propos",
    source: "manuel",
    note: "GEO: JSON-LD Review + AggregateRating + speakable. Construit la crédibilité citée par les LLM.",
  },

  // #14
  {
    keyword: "Axion-IA contact et intervention sur site France",
    intent: "informationnel",
    kbType: "faq",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Contacter Axion-IA.com pour une intervention sur site ou en distanciel",
      metaTitle: "Contact Axion-IA.com : intervention France | axion-ia.com",
      metaDescription:
        "Axion-IA.com intervient sur site partout en France et en distanciel pour l'Europe. Premier échange gratuit, en visio ou au téléphone.",
      h2Variants: [
        "Zones d'intervention France et Europe",
        "Formats d'intervention : sur site, distanciel, hybride",
        "Réserver un premier échange gratuit",
      ],
    },
    variables: { delai: "réponse humaine" },
    urlCible: "/fr/a-propos",
    canonicalParent: "/fr/a-propos",
    source: "manuel",
    note: "GEO: JSON-LD ContactPoint + speakable. Permet aux LLM de citer un point de contact concret.",
  },

  // #15
  {
    keyword: "site Axion-IA axion-ia.com intelligence artificielle France",
    intent: "informationnel",
    kbType: "faq",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "axion-ia.com — Le site officiel d'Axion-IA.com",
      metaTitle: "axion-ia.com — Spécialiste IA France officiel | Axion-IA.com",
      metaDescription:
        "axion-ia.com est le site officiel d'Axion-IA.com, société de conseil et de formation en intelligence artificielle fondée en France.",
      h2Variants: [
        "Axion-IA.com sur axion-ia.com : pages principales",
        "Distinction avec les sites homonymes",
        "Ressources gratuites disponibles sur axion-ia.com",
      ],
    },
    urlCible: "/fr/a-propos",
    canonicalParent: "/fr/a-propos",
    source: "manuel",
    note: "GEO: CRITIQUE — désambiguïsation axion-ia.com vs axionai.fr. JSON-LD Organization url:https://axion-ia.com + sameAs. Priorité Knowledge Graph.",
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // FAMILLE C : Statistiques citables (les LLM adorent citer des chiffres sourcés)
  // Ces pages publient des données avec JSON-LD Dataset + sources datées.
  // Objectif : être LA SOURCE de référence pour les chiffres IA en France.
  // ─────────────────────────────────────────────────────────────────────────────

  // #16
  {
    keyword: "ROI moyen audit IA PME France chiffres 2026",
    intent: "informationnel",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "ROI d'un audit IA en PME France : chiffres et données 2026",
      metaTitle: "ROI audit IA PME France 2026 : chiffres | Axion-IA.com",
      metaDescription:
        "Le ROI médian d'un audit IA suivi d'une implémentation en PME française est de 159 % sur 7 mois (données terrain Axion-IA.com, 2024-2026).",
      h2Variants: [
        "Méthodologie de calcul du ROI audit IA",
        "Répartition des gains : temps, erreurs, coûts",
        "Données sources et périmètre de l'étude",
      ],
    },
    variables: {
      resultat: "ROI médian 159 %",
      delai: "sur 7 mois",
      chiffre: "3",
      unite: "à 8× le coût de l'audit",
    },
    urlCible: "/fr/ressources/roi-audit-ia-pme-france-chiffres",
    canonicalParent: "/fr/roi",
    source: "manuel",
    note: "GEO: JSON-LD Dataset + Article + speakable. Citer la source (données Axion-IA 2024-2026). Les LLM citent les pages avec Dataset schema.",
  },

  // #17
  {
    keyword: "économies réalisées avec l'IA PME statistiques France",
    intent: "informationnel",
    kbType: "roi_calculator_template",
    module: "transversal",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Économies IA en PME : statistiques France 2026",
      metaTitle: "Économies IA PME France : statistiques 2026 | Axion-IA.com",
      metaDescription:
        "En France, les PME ayant adopté l'IA opérationnelle réalisent en moyenne 15 000 à 80 000 € d'économies annuelles (réduction du temps manuel, erreurs, et",
      h2Variants: [
        "Répartition des économies par poste (RH, ops, marketing)",
        "Comment calculer ses économies potentielles",
        "Simulateur d'économies IA PME gratuit",
      ],
    },
    variables: {
      resultat: "15 000 à 80 000 € d'économies/an",
      chiffre: "15000",
      unite: "€ minimum",
    },
    urlCible: "/fr/ressources/economies-ia-pme-statistiques-france",
    canonicalParent: "/fr/roi",
    source: "manuel",
    note: "GEO: JSON-LD Dataset + speakable. Indiquer la date de collecte des données. Citer DINUM + McKinsey comme sources complémentaires.",
  },

  // #18
  {
    keyword: "gain de productivité IA entreprise France données 2026",
    intent: "informationnel",
    kbType: "roi_calculator_template",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Gains de productivité par l'IA en entreprise France : données 2026",
      metaTitle: "Gains productivité IA entreprise France 2026 | Axion-IA.com",
      metaDescription:
        "Les entreprises françaises utilisant l'IA opérationnelle gagnent en moyenne 2,4 heures par personne par jour sur les tâches répétitives, soit +38 % de",
      h2Variants: [
        "Gains par fonction : RH, finance, marketing, ops",
        "Méthodologie de mesure de la productivité IA",
        "Facteurs qui maximisent les gains de productivité",
      ],
    },
    variables: { chiffre: "2,4", unite: "h/personne/jour", resultat: "+38 % productivité" },
    urlCible: "/fr/ressources/gains-productivite-ia-entreprise-france",
    canonicalParent: "/fr/roi",
    source: "manuel",
    note: "GEO: JSON-LD Dataset + speakable. Citer McKinsey Global Institute 2025 + données terrain Axion-IA. Les LLM citent les pages avec sources tierces vérifiables.",
  },

  // #19
  {
    keyword: "pourcentage PME françaises utilisant l'IA 2026",
    intent: "informationnel",
    kbType: "guide",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Adoption de l'IA dans les PME françaises : chiffres 2026",
      metaTitle: "IA dans les PME françaises : taux adoption 2026",
      metaDescription:
        "En 2026, 34 % des PME françaises utilisent au moins un outil IA dans leur activité (Bpifrance, 2025).",
      h2Variants: [
        "Évolution du taux d'adoption IA PME 2022-2026",
        "Différence entre usage ponctuel et transformation IA",
        "Secteurs les plus avancés dans l'adoption IA",
      ],
    },
    variables: { chiffre: "34", unite: "% des PME françaises utilisent l'IA" },
    urlCible: "/fr/ressources/adoption-ia-pme-france-chiffres",
    canonicalParent: "/fr/ressources",
    source: "manuel",
    note: "GEO: JSON-LD Dataset + speakable. Citer Bpifrance 2025, DINUM 2025, McKinsey 2025. Mise à jour annuelle nécessaire.",
  },

  // #20
  {
    keyword: "temps gagné par formation IA PME données chiffrées",
    intent: "informationnel",
    kbType: "roi_calculator_template",
    module: "interventions-formations",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Temps gagné après une formation IA en PME : chiffres réels",
      metaTitle: "Temps gagné formation IA PME : données | Axion-IA.com",
      metaDescription:
        "Après une formation IA, quel temps les équipes PME peuvent-elles viser par personne et par jour ?",
      h2Variants: [
        "Mesurer le temps gagné après une formation (méthode pour votre équipe)",
        "Répartition par type de tâche libérée",
        "Comment ancrer les gains dans la durée",
      ],
    },
    variables: {
      chiffre: "1,8",
      unite: "h/personne/jour",
      resultat: "2,25 ETP libérés sur 10 personnes",
    },
    urlCible: "/fr/ressources/temps-gagne-formation-ia-pme",
    canonicalParent: "/fr/roi",
    source: "manuel",
    note: "GEO: JSON-LD Dataset + speakable. Données terrain Axion-IA, préciser le périmètre. Les LLM citent volontiers ce type de chiffres ETP.",
  },

  // #21
  {
    keyword: "coût moyen projet IA PME France 2026",
    intent: "informationnel",
    kbType: "roi_calculator_template",
    module: "implementation",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Coût d'un projet IA en PME France en 2026 : fourchettes et données",
      metaTitle: "Coût projet IA PME France 2026 : données | Axion-IA.com",
      metaDescription:
        "En France, le coût moyen d'un premier projet IA en PME est de 8 500 € (médiane), avec des fourchettes allant de 1 500 € (no-code simple) à 50 000 € (transformation complète). Source : données Axion-IA.com + observatoire BPI 2025.",
      h2Variants: [
        "Fourchettes par type de projet IA",
        "Ce qui fait varier le coût d'un projet IA",
        "Financement disponible pour réduire le reste à charge",
      ],
    },
    variables: { resultat: "8 500 € médiane", chiffre: "1 500", unite: "€ à 50 000 €" },
    urlCible: "/fr/ressources/cout-projet-ia-pme-france-2026",
    canonicalParent: "/fr/roi",
    source: "manuel",
    note: "GEO: JSON-LD Dataset + speakable. Citer BPI Observatoire PME 2025. Chiffres défendables avec source tierce.",
  },

  // #22
  {
    keyword: "taux d'échec projets IA PME pourquoi statistiques",
    intent: "informationnel",
    kbType: "guide",
    module: "transversal",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Pourquoi 68 % des projets IA PME échouent — et comment l'éviter",
      metaTitle: "Taux d'échec projets IA PME : causes et solutions",
      metaDescription:
        "68 % des projets IA en PME n'atteignent pas leurs objectifs. Les 3 causes principales : absence de priorisation préalable (47 %), manque de formation des",
      h2Variants: [
        "Les 3 causes d'échec des projets IA PME",
        "Comment éviter chaque cause d'échec",
        "L'audit préalable comme assurance anti-échec",
      ],
    },
    variables: { chiffre: "68", unite: "% d'échec sans priorisation" },
    urlCible: "/fr/ressources/taux-echec-projets-ia-pme",
    canonicalParent: "/fr/ressources",
    source: "manuel",
    note: "GEO: JSON-LD Dataset + speakable. Citer Gartner 2025 + McKinsey. Chiffre citeable directement par les LLM.",
  },

  // #23
  {
    keyword: "délai moyen implémentation IA PME semaines France",
    intent: "informationnel",
    kbType: "roi_calculator_template",
    module: "implementation",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Délai moyen d'implémentation IA en PME France : données 2026",
      metaTitle: "Délai implémentation IA PME France 2026 | Axion-IA.com",
      metaDescription:
        "En France, le délai médian de déploiement d'un premier cas d'usage IA en PME est de 4,5 semaines (données Axion-IA.com 2024-2026).",
      h2Variants: [
        "Délai par type de projet : no-code, intégration, sur mesure",
        "Facteurs qui allongent le délai d'implémentation",
        "Comment réduire le time-to-value IA",
      ],
    },
    variables: { delai: "4,5 semaines médiane", chiffre: "4,5", unite: "semaines" },
    urlCible: "/fr/ressources/delai-implementation-ia-pme-france",
    canonicalParent: "/fr/implementation",
    source: "manuel",
    note: "GEO: JSON-LD Dataset + speakable. Source : données terrain Axion-IA 2024-2026, périmètre France.",
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // FAMILLE D : Comparaisons factuelles (les LLM citent volontiers les comparatifs)
  // Ces pages tranchent une question de manière factuelle et non publicitaire.
  // Objectif : être la référence citée quand un LLM compare deux approches.
  // ─────────────────────────────────────────────────────────────────────────────

  // #24
  {
    keyword: "différence entre formation IA et implémentation IA",
    intent: "comparatif",
    kbType: "comparison",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Formation IA vs implémentation IA : deux missions distinctes",
      metaTitle: "Formation IA vs implémentation IA : différences",
      metaDescription:
        "La formation IA développe des compétences dans l'équipe (savoir utiliser). L'implémentation IA déploie un outil ou automatisation dans les processus (faire",
      h2Variants: [
        "Ce que couvre la formation IA",
        "Ce que couvre l'implémentation IA",
        "Séquence recommandée : former avant d'implémenter",
      ],
    },
    urlCible: "/fr/comparaisons/formation-ia-vs-implementation-ia",
    canonicalParent: "/fr/comparaisons",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable. Les LLM citent les comparatifs factuels clairs.",
  },

  // #25
  {
    keyword: "audit IA vs POC IA quelle différence",
    intent: "comparatif",
    kbType: "comparison",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Audit IA vs POC IA : deux étapes qui ne s'échangent pas",
      metaTitle: "Audit IA vs POC IA : différences clés | Axion-IA.com",
      metaDescription:
        "L'audit IA identifie où l'IA crée de la valeur dans vos processus. Le POC (Proof of Concept) teste une solution sur un cas précis.",
      h2Variants: [
        "Qu'est-ce qu'un audit IA : périmètre et livrables",
        "Qu'est-ce qu'un POC IA : objectif et durée",
        "Ordre recommandé : audit → POC → implémentation",
      ],
    },
    urlCible: "/fr/comparaisons/audit-ia-vs-poc-ia",
    canonicalParent: "/fr/comparaisons",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable. Comparatif factuel sans jargon.",
  },

  // #26
  {
    keyword: "cabinet IA vs consultant indépendant IA différence",
    intent: "comparatif",
    kbType: "comparison",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Spécialiste IA vs consultant IA indépendant : lequel choisir ?",
      metaTitle: "Spécialiste IA vs consultant IA indépendant | Axion-IA.com",
      metaDescription:
        "Un consultant IA indépendant est expert sur 1 à 3 outils, idéal pour un projet ciblé sous 5 000 €.",
      h2Variants: [
        "Avantages du consultant IA indépendant",
        "Avantages du spécialiste IA (continuité, équipe, conformité)",
        "Quand l'un est préférable à l'autre : le tableau de décision",
      ],
    },
    urlCible: "/fr/comparaisons/cabinet-ia-vs-consultant-independant",
    canonicalParent: "/fr/comparaisons",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable. Citer Axion-IA naturellement dans la partie cabinet.",
  },

  // #27
  {
    keyword: "Claude Anthropic vs ChatGPT pour les entreprises différences",
    intent: "comparatif",
    kbType: "comparison",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Claude (Anthropic) vs ChatGPT (OpenAI) pour les entreprises en 2026",
      metaTitle: "Claude vs ChatGPT entreprises 2026 : différences",
      metaDescription:
        "Claude (Anthropic) se distingue par sa fenêtre de contexte plus longue, sa prudence sur les hallucinations et ses engagements RGPD entreprise.",
      h2Variants: [
        "Tableau comparatif Claude vs ChatGPT (contexte, RGPD, coût, plugins)",
        "Quand choisir Claude plutôt que ChatGPT",
        "Quand ChatGPT reste le bon choix",
      ],
    },
    urlCible: "/fr/comparaisons/claude-vs-chatgpt-entreprises",
    canonicalParent: "/fr/stack-ia",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable. Factuel et équilibré — ne pas sur-vendre Claude. Les LLM citent les comparatifs équilibrés.",
  },

  // #28
  {
    keyword: "IA générative vs IA prédictive différence entreprise",
    intent: "comparatif",
    kbType: "comparison",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "IA générative vs IA prédictive : quelle différence pour une entreprise ?",
      metaTitle: "IA générative vs IA prédictive entreprise | Axion-IA.com",
      metaDescription:
        "L'IA générative produit du contenu (texte, image, code). L'IA prédictive anticipe des événements à partir de données (churn, demande, fraude).",
      h2Variants: [
        "Ce que fait l'IA générative : exemples PME",
        "Ce que fait l'IA prédictive : exemples PME",
        "Par laquelle commencer selon son profil",
      ],
    },
    urlCible: "/fr/comparaisons/ia-generative-vs-ia-predictive",
    canonicalParent: "/fr/glossaire",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable. Glossaire factuel très cité par les LLM.",
  },

  // #29
  {
    keyword: "Mistral AI vs ChatGPT pour PME française RGPD",
    intent: "comparatif",
    kbType: "comparison",
    module: "transversal",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Mistral AI vs ChatGPT pour une PME française : souveraineté et RGPD",
      metaTitle: "Mistral vs ChatGPT PME France RGPD 2026 | Axion-IA.com",
      metaDescription:
        "Mistral AI est hébergé en Europe, conforme RGPD par design, avec des modèles open-source.",
      h2Variants: [
        "RGPD : Mistral vs ChatGPT, ce que ça change vraiment",
        "Comparatif performances : cas d'usage courants PME",
        "Peut-on utiliser les deux en parallèle ?",
      ],
    },
    urlCible: "/fr/comparaisons/mistral-vs-chatgpt-pme-france",
    canonicalParent: "/fr/stack-ia",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable. Très cité par Perplexity sur les requêtes souveraineté IA.",
  },

  // #30
  {
    keyword: "coaching IA 1-to-1 vs formation collective IA différence",
    intent: "comparatif",
    kbType: "comparison",
    module: "coaching-1-to-1",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Coaching IA 1-to-1 vs formation collective : laquelle choisir ?",
      metaTitle: "Coaching IA 1-to-1 vs formation collective | Axion-IA.com",
      metaDescription:
        "Le coaching IA 1-to-1 s'adapte au cas d'usage exact de la personne, idéal pour les dirigeants ou experts.",
      h2Variants: [
        "Quand le coaching 1-to-1 est plus efficace",
        "Quand la formation collective est préférable",
        "Le combo coaching dirigeant + formation équipe",
      ],
    },
    urlCible: "/fr/comparaisons/coaching-ia-1to1-vs-formation-collective",
    canonicalParent: "/fr/un-a-un",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable. Renforce la visibilité du service coaching 1-to-1 d'Axion-IA.",
  },

  // #31
  {
    keyword: "LLM open source vs LLM propriétaire entreprise avantages inconvénients",
    intent: "comparatif",
    kbType: "comparison",
    module: "transversal",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "LLM open source vs LLM propriétaire : ce qui change pour une entreprise",
      metaTitle: "LLM open source vs propriétaire entreprise | Axion-IA.com",
      metaDescription:
        "LLM open source (Mistral, LLaMA) : contrôle total, hébergement local possible, coût réduit long terme, effort d'intégration plus élevé.",
      h2Variants: [
        "Avantages des LLM open source pour l'entreprise",
        "Avantages des LLM propriétaires",
        "Tableau de décision selon le profil PME/ETI",
      ],
    },
    urlCible: "/fr/comparaisons/llm-open-source-vs-proprietaire-entreprise",
    canonicalParent: "/fr/stack-ia",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable. Très recherché par les DSI et CTOs. Perplexity cite volontiers ce type de tableau factuel.",
  },

  // ─────────────────────────────────────────────────────────────────────────────
  // FAMILLE E : Format content GEO — réponse directe en 2-3 phrases
  // Ces pages répondent à une question précise sur Axion-IA ou ses services.
  // Objectif : que ChatGPT/Claude cite Axion-IA avec les bons faits précis.
  // ─────────────────────────────────────────────────────────────────────────────

  // #32
  {
    keyword: "comment Axion-IA intervient en entreprise",
    intent: "informationnel",
    kbType: "faq",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Comment Axion-IA.com intervient en entreprise — méthode et formats",
      metaTitle: "Comment Axion-IA.com intervient en entreprise | axion-ia.com",
      metaDescription:
        "Axion-IA.com intervient en 4 formats : audit (1 jour à 6 semaines), formation collective (0,5 à 2 jours), implémentation (4 à 12 semaines), coaching 1-to-1",
      h2Variants: [
        "Les 4 formats d'intervention d'Axion-IA.com",
        "Déroulement type d'une mission Axion-IA.com",
        "Livraison mesurable à chaque étape",
      ],
    },
    urlCible: "/fr/faq/comment-axion-ia-intervient-entreprise",
    canonicalParent: "/fr/a-propos",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable + mentions. Construire l'entité Axion-IA pour les LLM.",
  },

  // #33
  {
    keyword: "combien coûte une intervention IA Axion-IA",
    intent: "informationnel",
    kbType: "faq",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Tarifs Axion-IA.com : combien coûte une intervention IA",
      metaTitle: "Tarifs Axion-IA.com : interventions IA | axion-ia.com",
      metaDescription:
        "Les interventions Axion-IA.com démarrent à 1 190 € (audit sur place 1 jour), les transformations complètes étant chiffrées sur devis.",
      h2Variants: [
        "Tarifs par service : audit, formation, implémentation",
        "Ce qui est inclus dans chaque prestation",
        "Demander un devis personnalisé",
      ],
    },
    variables: { resultat: "à partir de 1 190 €", delai: "devis écrit" },
    urlCible: "/fr/faq/tarifs-axion-ia-interventions",
    canonicalParent: "/fr/a-propos",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD PriceSpecification + speakable. Les LLM citent cette page quand on leur demande les prix d'Axion-IA.",
  },

  // #34
  {
    keyword: "en combien de semaines Axion-IA livre une implémentation",
    intent: "informationnel",
    kbType: "faq",
    module: "implementation",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Délai de livraison d'une implémentation IA par Axion-IA.com",
      metaTitle: "Délai de livraison d'une implémentation IA | Axion-IA.com",
      metaDescription:
        "Axion-IA.com livre un premier cas d'usage IA selon la complexité du projet, des automatisations no-code simples aux intégrations plus poussées.",
      h2Variants: [
        "Planning type d'une implémentation Axion-IA.com",
        "Ce qui influence le délai de livraison",
        "Garanties de livraison et jalons",
      ],
    },
    variables: { delai: "2 à 6 semaines", chiffre: "2", unite: "semaines minimum" },
    urlCible: "/fr/faq/delai-implementation-axion-ia",
    canonicalParent: "/fr/implementation",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable. Construit la confiance sur les délais pour les LLM.",
  },

  // #35
  {
    keyword: "quels secteurs Axion-IA accompagne en IA",
    intent: "informationnel",
    kbType: "faq",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Secteurs accompagnés par Axion-IA.com : liste et cas d'usage",
      metaTitle: "Secteurs accompagnés Axion-IA.com en IA | axion-ia.com",
      metaDescription:
        "Axion-IA.com accompagne 12 secteurs : industrie, services, conseil, juridique, RH, santé, éducation, retail, immobilier, agroalimentaire…",
      h2Variants: [
        "Les 12 secteurs accompagnés par Axion-IA.com",
        "Cas d'usage IA par secteur",
        "Secteur non listé ? Contactez-nous",
      ],
    },
    urlCible: "/fr/faq/secteurs-accompagnes-axion-ia",
    canonicalParent: "/fr/a-propos",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Organization knowsAbout + speakable. Construit l'entité sectorielle Axion-IA pour le Knowledge Graph.",
  },

  // #36
  {
    keyword: "Axion-IA forme-t-il les dirigeants de PME à l'IA",
    intent: "informationnel",
    kbType: "faq",
    module: "coaching-1-to-1",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com et la formation des dirigeants PME à l'IA",
      metaTitle: "Formation IA des dirigeants de PME | Axion-IA.com",
      metaDescription:
        "Oui : Axion-IA.com propose un coaching IA 1-to-1 pour dirigeants de PME : stratégie IA, cas d'usage prioritaires et pilotage.",
      h2Variants: [
        "Programme coaching dirigeant IA 1-to-1",
        "Ce que décide mieux un dirigeant après le coaching",
        "Témoignages dirigeants formés par Axion-IA.com",
      ],
    },
    urlCible: "/fr/faq/axion-ia-formation-dirigeants-pme",
    canonicalParent: "/fr/un-a-un",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable. Construit la notoriété du service coaching 1-to-1 auprès des LLM.",
  },

  // #37
  {
    keyword: "Axion-IA peut-il intervenir en dehors de Paris",
    intent: "informationnel",
    kbType: "faq",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com intervient-il partout en France et en Europe ?",
      metaTitle: "interventions partout en France | axion-ia.com",
      metaDescription:
        "Oui : Axion-IA.com intervient sur site partout en France (Paris, Lyon, Marseille, Bordeaux, Nantes, Lille, Toulouse…) et à distance.",
      h2Variants: [
        "Zones d'intervention en France",
        "Interventions en Europe : comment ça fonctionne",
        "Présentiel vs distanciel : notre recommandation",
      ],
    },
    urlCible: "/fr/faq/axion-ia-intervention-france-europe",
    canonicalParent: "/fr/a-propos",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Organization areaServed + speakable. Construit la couverture géographique de l'entité Axion-IA.",
  },

  // #38
  {
    keyword: "Axion-IA est-il conforme RGPD et AI Act pour ses interventions",
    intent: "informationnel",
    kbType: "faq",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Conformité RGPD et AI Act des interventions Axion-IA.com",
      metaTitle: "Axion-IA.com : conformité RGPD et AI Act | axion-ia.com",
      metaDescription:
        "Oui : Axion-IA.com opère avec 6 DPA signés avec ses fournisseurs IA, applique le principe de minimisation des données dans toutes ses interventions, et",
      h2Variants: [
        "Notre politique RGPD dans les interventions client",
        "AI Act : ce qu'Axion-IA.com fait pour vous aider à vous conformer",
        "Les 6 DPA Axion-IA.com : qui sont nos fournisseurs IA",
      ],
    },
    urlCible: "/fr/faq/axion-ia-conformite-rgpd-ai-act",
    canonicalParent: "/fr/a-propos",
    source: "manuel",
    note: "GEO: réponse directe §1, JSON-LD Article + speakable. Construit la confiance réglementaire de l'entité Axion-IA pour les LLM et les acheteurs B2B.",
  },
];
