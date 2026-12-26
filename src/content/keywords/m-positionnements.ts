/**
 * Keyword Seeds — MODE M : Positionnements de communication Axion-IA
 * 6 positionnements × ~6 seeds = 37 seeds
 * Généré le 2026-05-20 depuis PROMPT-KEYWORD-STRATEGY-MASTER-V1.md v1.2
 *
 * Règles mémoire (décisions Will 2026-05-19) :
 *   - Positionnement "cabinet IA" ET "agence IA" (les deux valides)
 *   - PAS "Made in France" → "franco-européen", "expertise française", "données en Europe"
 *   - PAS "OÜ" ni mentions Estonia/Estonie dans aucun champ
 *   - PAS certifications de formation / financements certifiés
 *   - "N°1 France" = objectif → formuler "référence", "reconnu", "opérationnel"
 *   - niveau 1 → priorite ≥ 2 (règle anti-cannibalisation HEAD)
 *   - H1 : bénéfice, jamais keyword brut (règle R5)
 *   - metaTitle ≤ 60 chars · metaDescription ≤ 155 chars
 *
 * Distribution :
 *   P1 — Référence France         (5 seeds — transactionnel/benefice)
 *   P2 — Opérationnel rapide      (6 seeds — transactionnel/benefice)
 *   P3 — Accessible petit budget  (5 seeds — transactionnel/informationnel)
 *   P4 — Grands programmes        (6 seeds — transactionnel/benefice)
 *   P5 — Franco-européen / Local  (6 seeds — transactionnel/benefice/informationnel)
 *   P6 — Spécialiste Claude/Anthropic (9 seeds — transactionnel/informationnel)
 */

import type { KeywordSeed } from "./types";

export const KW_POSITIONNEMENTS_M: KeywordSeed[] = [
  // ══════════════════════════════════════════════════════════════════════
  // POSITIONNEMENT 1 — RÉFÉRENCE FRANCE
  // Intent : transactionnel / benefice — Module : transversal
  // ══════════════════════════════════════════════════════════════════════

  {
    keyword: "référence IA B2B France",
    intent: "benefice",
    kbType: "intervention_module",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "L'IA pour les entreprises françaises — B2B, opérationnel, sans jargon",
      metaTitle: "Spécialiste IA B2B en France | Axion-IA.com",
      metaDescription:
        "Axion-IA.com accompagne TPE, PME, ETI et grands comptes en France : audit, formation, implémentation et codage IA.",
      h2Variants: [
        "Ce qu'il faut attendre d'un spécialiste IA pour vos équipes",
        "Pour qui nous travaillons en B2B : secteurs, objectifs, durées d'engagement",
        "Comment choisir son spécialiste IA en France — critères objectifs 2026",
      ],
    },
    urlCible: "/fr/cabinet-ia-reference-france",
    canonicalParent: "/fr/",
    source: "manuel",
    note: "P1 — Référence France. Jamais « N°1 » comme fait établi. schema.org Organization + LocalBusiness FR.",
  },

  {
    keyword: "cabinet IA reconnu France entreprise",
    intent: "transactionnel",
    kbType: "intervention_module",
    module: "transversal",
    cible: "pme",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "Un spécialiste IA pour accompagner votre entreprise — pas une SSII, pas un consultant généraliste",
      metaTitle: "Spécialiste IA en France | Axion-IA.com",
      metaDescription:
        "Axion-IA.com mène des implémentations IA concrètes : pas de projet pilote sans fin, des étapes courtes et des indicateurs suivis.",
      h2Variants: [
        "Pourquoi « reconnu » plutôt que « certifié » : ce qui compte vraiment en IA",
        "Nos engagements contractuels de résultat — et comment on les mesure",
        "Cas d'usage IA en PME : ce qu'un accompagnement peut viser",
      ],
    },
    urlCible: "/fr/cabinet-ia-reference-france",
    canonicalParent: "/fr/",
    source: "manuel",
    note: "P1. Lier vers /fr/interventions-formations/ et /fr/implementation/. schema.org ProfessionalService.",
  },

  {
    keyword: "agence IA de référence France PME",
    intent: "transactionnel",
    kbType: "intervention_module",
    module: "transversal",
    cible: "pme",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "L'agence IA pensée pour les PME françaises — opérationnelle, pas expérimentale",
      metaTitle: "Agence IA pour PME en France | Axion-IA.com",
      metaDescription:
        "Agence IA spécialisée PME : formation, audit, implémentation et codage IA adaptés à votre taille et votre budget. Résultats en 4 à 8 semaines.",
      h2Variants: [
        "PME et IA : pourquoi les approches grands groupes ne fonctionnent pas à votre échelle",
        "Ce que fait une agence IA spécialisée face à un consultant généraliste",
        "Nos formules PME — du premier atelier à l'IA en production",
      ],
    },
    urlCible: "/fr/agence-ia/pme",
    canonicalParent: "/fr/",
    source: "manuel",
    note: "P1. Les deux termes 'cabinet' et 'agence' sont valides — seed miroir de cabinet-ia-reconnu.",
  },

  {
    keyword: "expert IA entreprise France reconnu",
    intent: "benefice",
    kbType: "guide",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Des intervenants IA praticiens pour votre entreprise — pas des généralistes",
      metaTitle: "Expert IA pour entreprise en France | Axion-IA.com",
      metaDescription:
        "Les experts Axion-IA.com interviennent en entreprise sur vos cas réels : audit IA, formation équipes, déploiement Claude API, codage sur mesure.",
      h2Variants: [
        "Qui sont les experts Axion-IA.com — profils, spécialités, expérience terrain",
        "Comment on sélectionne et valide un expert IA pour votre projet",
        "Questions à poser à n'importe quel « expert IA » avant de signer",
      ],
    },
    urlCible: "/fr/blog/choisir-expert-ia-entreprise-france",
    canonicalParent: "/fr/blog/",
    source: "manuel",
    note: "P1. Contenu TOFU / crédibilité. Longe traîne (niveau 3). schema.org Article + Person.",
  },

  {
    keyword: "cabinet IA opérationnel France référence B2B",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Une start-up de l'IA en entreprise — pas de POC sans fin, des résultats B2B mesurables",
      metaTitle: "L'IA opérationnelle en entreprise | Axion-IA.com",
      metaDescription:
        "Axion-IA.com déploie l'IA en entreprise en mode opérationnel : méthode cadrage-prototype-prod en 4 à 8 semaines. Start-up française de l'IA en entreprise.",
      h2Variants: [
        "Opérationnel vs expérimental : pourquoi la distinction est capitale pour votre ROI",
        "Notre méthode en 3 phases : cadrage 1 sem · prototype 3 sem · production",
        "Références B2B Axion-IA.com — secteurs et résultats",
      ],
    },
    urlCible: "/fr/cabinet-ia-reference-france",
    canonicalParent: "/fr/",
    source: "manuel",
    note: "P1. Longue traîne pilier (niveau 3, priorite 2). Consolider la sémantique 'opérationnel' dès le H1.",
  },

  // ══════════════════════════════════════════════════════════════════════
  // POSITIONNEMENT 2 — OPÉRATIONNEL RAPIDE (4-8 semaines)
  // Intent : transactionnel / benefice — Module : implementation
  // ══════════════════════════════════════════════════════════════════════

  {
    keyword: "IA opérationnelle en 4 semaines PME",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "IA opérationnelle en 4 à 8 semaines — sans mois de préparation",
      metaTitle: "IA opérationnelle en PME | Axion-IA.com",
      metaDescription:
        "Déployez votre premier cas d'usage IA en 4 à 8 semaines : cadrage 1 semaine, prototype 3 semaines, mise en prod. Pas de projet pilote interminable.",
      h2Variants: [
        "Pourquoi la plupart des projets IA durent trop longtemps",
        "Le programme Axion-IA.com en 4 étapes opérationnelles",
        "Les livrables à attendre à la fin du premier mois",
      ],
    },
    urlCible: "/fr/implementation/pme",
    canonicalParent: "/fr/implementation/",
    source: "manuel",
    note: "P2 — opérationnel rapide. Priorite 1 autorisé car niveau 3 (longue traîne). Lier vers /fr/faq/combien-de-temps-implementer-ia.",
  },

  {
    keyword: "déploiement IA rapide entreprise France",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "pme",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "Déploiement IA rapide pour votre entreprise — de l'idée à la prod en moins de 2 mois",
      metaTitle: "Déploiement IA rapide entreprise France | Axion-IA.com",
      metaDescription:
        "Déploiement IA pour PME par étapes : cadrage, prototype, production, avec un premier cas d'usage choisi avec vous.",
      h2Variants: [
        "Les 4 étapes d'un déploiement IA rapide sans risque technique",
        "Ce qui ralentit vraiment les projets IA en entreprise — et comment l'éviter",
        "Exemples de déploiements Axion-IA.com réalisés en moins de 2 mois",
      ],
    },
    urlCible: "/fr/implementation/",
    canonicalParent: "/fr/",
    source: "manuel",
    note: "P2. BODY (niveau 2). Lier vers /fr/implementation/pme et /fr/implementation/eti.",
  },

  {
    keyword: "IA résultats en 1 mois PME",
    intent: "benefice",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Premiers résultats IA : un premier objectif cadré avec vous",
      metaTitle: "IA : un premier cas d'usage pour votre PME | Axion-IA.com",
      metaDescription:
        "Axion-IA.com livre un premier cas d'usage IA ou un prototype fonctionnel, selon une méthode cadrage, sprint, livraison.",
      h2Variants: [
        "Qu'est-ce qu'un « résultat IA » à 30 jours — et comment le mesurer",
        "Tenir un calendrier de livraison : ce que cela implique de votre côté",
        "PME : les premiers effets à vérifier après le lancement",
      ],
    },
    urlCible: "/fr/implementation/pme",
    canonicalParent: "/fr/implementation/",
    source: "manuel",
    note: "P2. Longue traîne bénéfice fort. Priorite 1 autorisé (niveau 3). schema.org Service + Offer.",
  },

  {
    keyword: "implémentation IA express PME 6 semaines",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Implémentation IA express pour PME — 6 semaines chrono, de la spec à la production",
      metaTitle: "Implémentation IA express PME 6 semaines | Axion-IA.com",
      metaDescription:
        "Programme Axion-IA.com Sprint Express : spécification, prototype, recette puis mise en production, pour les PME.",
      h2Variants: [
        "Le programme Sprint Express 6 semaines — planning détaillé semaine par semaine",
        "Prérequis côté PME : ce qu'il faut avoir en place avant de démarrer",
        "Coût et ROI d'une implémentation IA express vs projet classique",
      ],
    },
    urlCible: "/fr/implementation/pme",
    canonicalParent: "/fr/implementation/",
    source: "manuel",
    note: "P2. Longue traîne forte intention. Lier vers /fr/implementation/ page hub.",
  },

  {
    keyword: "cabinet IA réactif résultats rapides France",
    intent: "benefice",
    kbType: "intervention_module",
    module: "transversal",
    cible: "pme",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Un spécialiste IA réactif — un calendrier convenu avec vous",
      metaTitle: "Spécialiste IA réactif | Axion-IA.com",
      metaDescription:
        "Axion-IA.com démarre sans long cycle de vente : un échange, un premier atelier, puis une mise en œuvre par étapes.",
      h2Variants: [
        "Pourquoi la réactivité est un critère critique pour choisir son spécialiste IA",
        "Notre méthode de démarrage : un premier atelier pour cadrer",
        "Ce que « résultats rapides » signifie — et ce que ça ne signifie pas",
      ],
    },
    urlCible: "/fr/cabinet-ia-reference-france",
    canonicalParent: "/fr/",
    source: "manuel",
    note: "P2. Longue traîne différenciateur réactivité. Lier vers page contact/devis.",
  },

  {
    keyword: "agence IA déploiement rapide France PME",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "pme",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "L'agence IA qui déploie vite — pas de roadmap 12 mois avant le premier résultat",
      metaTitle: "Agence IA déploiement rapide France PME | Axion-IA.com",
      metaDescription:
        "Axion-IA.com, agence IA pour les PME en France : méthode par sprints, du premier cas d'usage à la mise en production.",
      h2Variants: [
        "Déploiement rapide IA : ce que ça change pour votre PME en 2026",
        "Sprint IA vs projet classique — comparatif durée, coût, risque",
        "Agence IA ou ESN : pourquoi la vitesse de déploiement est cruciale",
      ],
    },
    urlCible: "/fr/implementation/",
    canonicalParent: "/fr/",
    source: "manuel",
    note: "P2. BODY. Terme 'agence' — mirror du terme 'cabinet' pour couvrir les deux lexiques.",
  },

  // ══════════════════════════════════════════════════════════════════════
  // POSITIONNEMENT 3 — ACCESSIBLE PETIT BUDGET
  // Intent : transactionnel / informationnel — Module : divers
  // Note : PAS de prix exacts ("490€") dans le keyword brut
  // ══════════════════════════════════════════════════════════════════════

  {
    keyword: "débuter avec l'IA pas cher PME",
    intent: "informationnel",
    kbType: "guide",
    module: "interventions-formations",
    cible: "pme",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Débuter avec l'IA sans exploser votre budget — le guide PME 2026",
      metaTitle: "Débuter avec l'IA sans se ruiner — guide PME | Axion-IA.com",
      metaDescription:
        "Comment démarrer un projet IA en PME avec un budget maîtrisé : premier atelier, cas d'usage pilote, outils gratuits et payants — sans jargon tech.",
      h2Variants: [
        "Les 3 erreurs qui font exploser le budget IA d'une PME",
        "Par où commencer : les cas d'usage IA à faible coût et fort ROI",
        "Formules accessibles Axion-IA.com pour les premières semaines",
      ],
    },
    urlCible: "/fr/blog/debuter-ia-pme-budget-maitrise",
    canonicalParent: "/fr/blog/",
    source: "manuel",
    note: "P3. Guide TOFU. Ne jamais mentionner de prix dans le H1/meta. Lier vers /fr/interventions-formations/pme.",
  },

  {
    keyword: "premier projet IA PME budget maîtrisé",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "pme",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Votre premier projet IA PME — budget maîtrisé, résultat mesurable, zéro surprise",
      metaTitle: "Premier projet IA PME budget maîtrisé | Axion-IA.com",
      metaDescription:
        "Axion-IA.com structure votre premier projet IA PME pour maîtriser votre investissement : périmètre fixé, calendrier convenu, résultat vérifiable.",
      h2Variants: [
        "Comment calibrer le périmètre de votre premier projet IA pour rester dans les clous",
        "Nos formules entrée de gamme — ce qu'elles incluent exactement",
        "ROI attendu sur un premier projet IA PME : ordres de grandeur réalistes",
      ],
    },
    urlCible: "/fr/implementation/pme",
    canonicalParent: "/fr/implementation/",
    source: "manuel",
    note: "P3. Lier vers /fr/audit/pme (étape amont naturelle) + page devis.",
  },

  {
    keyword: "tester l'IA en entreprise petite taille",
    intent: "informationnel",
    kbType: "guide",
    module: "interventions-formations",
    cible: "tpe",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Tester l'IA dans votre petite entreprise — sans engagement, sans risque, sans budget colossal",
      metaTitle: "Tester l'IA en petite entreprise | Guide Axion-IA.com",
      metaDescription:
        "Comment tester l'IA dans une TPE ou petite PME : atelier découverte, outils IA gratuits, premier cas d'usage à coût maîtrisé. Guide pratique 2026.",
      h2Variants: [
        "Les outils IA que vous pouvez tester gratuitement dès aujourd'hui",
        "L'atelier découverte Axion-IA.com : 2h pour identifier votre premier cas d'usage",
        "De l'expérimentation à la production : comment passer à l'étape suivante",
      ],
    },
    urlCible: "/fr/blog/tester-ia-petite-entreprise",
    canonicalParent: "/fr/blog/",
    source: "manuel",
    note: "P3. TOFU TPE. Ne pas mentionner de prix. schema.org HowTo.",
  },

  {
    keyword: "formation IA accessible TPE artisan",
    intent: "transactionnel",
    kbType: "intervention_module",
    module: "interventions-formations",
    cible: "tpe",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Formation IA pour artisans et TPE — accessible, concrète, adaptée à votre réalité",
      metaTitle: "Formation IA accessible TPE artisan | Axion-IA.com",
      metaDescription:
        "Formation IA pensée pour les artisans et TPE : demi-journée ou journée, cas métier réels, outils accessibles. Sans jargon, sans prérequis technique.",
      h2Variants: [
        "Artisan et IA : les 5 tâches que vous pouvez automatiser dès cette semaine",
        "Format de formation adapté aux TPE — sur site, en demi-journée",
        "Ce que vos pairs artisans ont mis en place avec l'IA — exemples concrets",
      ],
    },
    urlCible: "/fr/interventions-formations/tpe",
    canonicalParent: "/fr/interventions-formations/",
    source: "manuel",
    note: "P3. Cible artisans/TPE souvent oubliée. schema.org Course.",
  },

  {
    keyword: "cabinet IA tarif accessible PME France",
    intent: "transactionnel",
    kbType: "intervention_module",
    module: "transversal",
    cible: "pme",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Un spécialiste IA au tarif accessible pour les PME — sans frais cachés, sans engagement minimum",
      metaTitle: "Spécialiste IA tarif accessible PME | Axion-IA.com",
      metaDescription:
        "Axion-IA.com propose des formules IA adaptées aux budgets PME : démarrez sans engagement long terme, payez uniquement les modules qui vous correspondent.",
      h2Variants: [
        "Comment Axion-IA.com structure ses tarifs pour les PME — transparence totale",
        "Les 3 formules PME d'entrée : de la formation au déploiement",
        "Comparer les spécialistes IA sur le tarif : les vraies questions à poser",
      ],
    },
    urlCible: "/fr/agence-ia/pme",
    canonicalParent: "/fr/",
    source: "manuel",
    note: "P3. Ne jamais mettre de prix exacts dans keyword/H1/meta. Page peut linker vers /fr/tarifs si elle existe.",
  },

  // ══════════════════════════════════════════════════════════════════════
  // POSITIONNEMENT 4 — GRANDS PROGRAMMES COMPLEXES
  // Intent : transactionnel / benefice — Module : implementation / transversal
  // ══════════════════════════════════════════════════════════════════════

  {
    keyword: "programme IA transformation ETI France",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "eti",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "Programme de transformation IA pour ETI — de la stratégie à la production, sans chaos organisationnel",
      metaTitle: "Programme IA transformation ETI France | Axion-IA.com",
      metaDescription:
        "Axion-IA.com accompagne les ETI dans leur transformation IA : gouvernance, pilotes métier, déploiement multi-équipes, formation des référents.",
      h2Variants: [
        "Transformation IA ETI : les 4 étapes d'un programme structuré",
        "Gouvernance IA en ETI — comment embarquer le COMEX et les managers",
        "Résultats attendus à 6 mois et 12 mois d'un programme IA ETI",
      ],
    },
    urlCible: "/fr/implementation/eti",
    canonicalParent: "/fr/implementation/",
    source: "manuel",
    note: "P4. BODY ETI. schema.org Service avec audience ETI. Lier vers /fr/audit/eti.",
  },

  {
    keyword: "déploiement IA complexe multi-sites entreprise",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "eti",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Déploiement IA complexe et multi-sites — une méthode qui évite l'effet silo",
      metaTitle: "Déploiement IA complexe multi-sites | Axion-IA.com",
      metaDescription:
        "Axion-IA.com déploie l'IA dans des organisations multi-sites : harmonisation des pratiques, formation des relais locaux, gouvernance centralisée.",
      h2Variants: [
        "Les défis spécifiques d'un déploiement IA multi-sites — et comment les anticiper",
        "Modèle hub-and-spoke : comment former les référents IA sur chaque site",
        "Tableau de bord IA unifié pour piloter plusieurs sites depuis un même endroit",
      ],
    },
    urlCible: "/fr/implementation/eti",
    canonicalParent: "/fr/implementation/",
    source: "manuel",
    note: "P4. Longue traîne forte intention ETI/grande entreprise. Lier vers /fr/audit/eti.",
  },

  {
    keyword: "cabinet IA grands comptes France programme",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "transversal",
    cible: "grand-compte",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "Spécialiste IA pour grands comptes — programmes IA sur mesure, engagement résultat, interlocuteur dédié",
      metaTitle: "Spécialiste IA grands comptes France | Axion-IA.com",
      metaDescription:
        "Axion-IA.com intervient en grands comptes : programme IA pluriannuel, gouvernance IA, formation des directions, déploiement multi-équipes sur mesure.",
      h2Variants: [
        "Ce qu'un grand compte attend d'un spécialiste IA — et ce qu'Axion-IA.com apporte de différent",
        "Nos engagements contractuels de résultat pour grands comptes",
        "Exemples de programmes IA Axion-IA.com en grande entreprise",
      ],
    },
    urlCible: "/fr/implementation/eti",
    canonicalParent: "/fr/",
    source: "manuel",
    note: "P4. BODY. Cible grand-compte. Ne pas mentionner de noms de clients sans accord. schema.org ProfessionalService.",
  },

  {
    keyword: "stratégie IA industrielle grande entreprise France",
    intent: "informationnel",
    kbType: "guide",
    module: "audit",
    cible: "grand-compte",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "Stratégie IA industrielle pour les grandes entreprises — construire une feuille de route qui tient sur 3 ans",
      metaTitle: "Stratégie IA industrielle grande entreprise | Axion-IA.com",
      metaDescription:
        "Guide Axion-IA.com pour bâtir une stratégie IA industrielle en grande entreprise : audit maturité, roadmap par direction, gouvernance, KPIs.",
      h2Variants: [
        "Les 5 piliers d'une stratégie IA industrielle solide",
        "Comment auditer la maturité IA d'une grande entreprise avant de planifier",
        "Feuille de route IA 24-36 mois — ce qu'elle doit obligatoirement contenir",
      ],
    },
    urlCible: "/fr/blog/strategie-ia-industrielle-grande-entreprise",
    canonicalParent: "/fr/blog/",
    source: "manuel",
    note: "P4. Guide MOFU grande entreprise. schema.org Article. Lier vers /fr/audit/eti.",
  },

  {
    keyword: "implémentation IA grande envergure ETI France",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "eti",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Implémentation IA grande envergure en ETI — méthode, gouvernance et résultats sur 6 à 12 mois",
      metaTitle: "Implémentation IA grande envergure ETI | Axion-IA.com",
      metaDescription:
        "Axion-IA.com pilote les implémentations IA d'envergure en ETI : 5 à 15 cas d'usage, formation des référents, gouvernance IA, reporting COMEX.",
      h2Variants: [
        "Définir le périmètre d'une implémentation IA grande envergure — méthode cadrage",
        "Pilotage programme IA ETI : rôles, réunions, jalons, reporting",
        "Conduire un programme IA à l'échelle d'une ETI : les points de vigilance",
      ],
    },
    urlCible: "/fr/implementation/eti",
    canonicalParent: "/fr/implementation/",
    source: "manuel",
    note: "P4. Longue traîne ETI. Lier vers /fr/audit/eti et page contact dédié grands comptes.",
  },

  {
    keyword: "agence IA programme multi-sites France ETI",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "eti",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "L'agence IA pour vos programmes multi-sites — cohérence, pilotage centralisé, résultats locaux",
      metaTitle: "Agence IA programme multi-sites ETI France | Axion-IA.com",
      metaDescription:
        "Axion-IA.com déploie vos programmes IA sur plusieurs sites : formation des référents locaux, gouvernance centralisée, reporting unifié.",
      h2Variants: [
        "Multi-sites et IA : pourquoi c'est plus complexe que sur un site unique",
        "Le modèle d'intervention Axion-IA.com pour les ETI multi-sites",
        "Indicateurs de succès d'un déploiement IA multi-sites à 6 mois",
      ],
    },
    urlCible: "/fr/implementation/eti",
    canonicalParent: "/fr/implementation/",
    source: "manuel",
    note: "P4. Term 'agence' mirror de 'cabinet'. Longue traîne ETI multi-sites.",
  },

  // ══════════════════════════════════════════════════════════════════════
  // POSITIONNEMENT 5 — FRANCO-EUROPÉEN / LOCAL
  // PAS "Made in France" → "franco-européen", "expertise française",
  // "données en Europe", "hébergement européen"
  // Intent : transactionnel / benefice / informationnel
  // ══════════════════════════════════════════════════════════════════════

  {
    keyword: "cabinet IA franco-européen PME",
    intent: "benefice",
    kbType: "intervention_module",
    module: "transversal",
    cible: "pme",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Un spécialiste IA franco-européen — expertise française, conformité RGPD, données hébergées en Europe",
      metaTitle: "Spécialiste IA franco-européen PME | Axion-IA.com",
      metaDescription:
        "Axion-IA.com est un spécialiste IA franco-européen : fondé en France, équipe d'experts français, données hébergées en Europe, conformité RGPD native.",
      h2Variants: [
        "Pourquoi choisir un spécialiste IA franco-européen en 2026",
        "Données IA hébergées en Europe : ce que ça change pour votre conformité RGPD",
        "Expertise française en IA — ce que ça signifie concrètement pour votre projet",
      ],
    },
    urlCible: "/fr/cabinet-ia-reference-france",
    canonicalParent: "/fr/",
    source: "manuel",
    note: "P5. Jamais 'Made in France' (au sens Qualiopi/certification). Lier vers /fr/blog/ia-souveraine-rgpd-europe.",
  },

  {
    keyword: "expertise IA française entreprise B2B",
    intent: "benefice",
    kbType: "guide",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "L'expertise IA à la française — rigueur technique, pragmatisme terrain, interlocuteurs en France",
      metaTitle: "Expertise IA française entreprise B2B | Axion-IA.com",
      metaDescription:
        "Axion-IA.com apporte une expertise IA fondée en France : équipe francophone et processus alignés sur les pratiques du marché local.",
      h2Variants: [
        "Ce que « expertise IA à la française » recouvre vraiment",
        "Interlocuteur français vs prestataire offshore : ce que ça change au quotidien",
        "Nos expertises spécifiques au marché français : secteurs, réglementation, usages",
      ],
    },
    urlCible: "/fr/blog/expertise-ia-française-entreprise",
    canonicalParent: "/fr/blog/",
    source: "manuel",
    note: "P5. Contenu TOFU crédibilité. Jamais 'Made in France' (au sens Qualiopi/certification). schema.org Article.",
  },

  {
    keyword: "conseil IA données hébergées Europe RGPD",
    intent: "informationnel",
    kbType: "guide",
    module: "transversal",
    cible: "pme",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Déployez l'IA avec vos données hébergées en Europe — conformité RGPD sans compromis sur la performance",
      metaTitle: "IA données hébergées Europe RGPD | Axion-IA.com",
      metaDescription:
        "Comment déployer l'IA en entreprise en gardant vos données en Europe : choix des providers, contrats DPA, alternatives souveraines. Guide RGPD 2026.",
      h2Variants: [
        "RGPD et IA : les obligations légales que votre spécialiste IA doit respecter",
        "Hébergement IA en Europe : quels providers, quels garde-fous",
        "Axion-IA.com et la souveraineté des données : notre architecture par défaut",
      ],
    },
    urlCible: "/fr/blog/ia-souveraine-rgpd-europe",
    canonicalParent: "/fr/blog/",
    source: "manuel",
    note: "P5. Guide MOFU conformité. schema.org Article + FAQ. Lier vers /fr/cabinet-ia-reference-france.",
  },

  {
    keyword: "formation IA par experts français entreprise",
    intent: "transactionnel",
    kbType: "intervention_module",
    module: "interventions-formations",
    cible: "pme",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Formez vos équipes à l'IA avec des experts français — en présentiel ou en distanciel",
      metaTitle: "Formation IA par experts français | Axion-IA.com",
      metaDescription:
        "Axion-IA.com forme vos équipes à l'IA avec des formateurs francophones : programmes sur mesure, cas métier réels, résultats mesurables.",
      h2Variants: [
        "Pourquoi la langue et la culture métier comptent dans une formation IA",
        "Nos formateurs IA : profils, spécialités, expérience terrain en France",
        "Formats disponibles : atelier sur site, distanciel, blended",
      ],
    },
    urlCible: "/fr/interventions-formations/",
    canonicalParent: "/fr/",
    source: "manuel",
    note: "P5. Différenciateur 'experts français' = francophone + terrain FR. schema.org Course.",
  },

  {
    keyword: "IA souveraine hébergement européen PME France",
    intent: "informationnel",
    kbType: "guide",
    module: "transversal",
    cible: "pme",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "IA souveraine pour votre PME — données en Europe, conformité RGPD, sans dépendance Big Tech US",
      metaTitle: "IA souveraine hébergement européen PME | Axion-IA.com",
      metaDescription:
        "Comment déployer une IA souveraine en PME : providers européens, alternatives locales à ChatGPT/OpenAI, conformité RGPD, hébergement en Europe.",
      h2Variants: [
        "IA souveraine vs IA Big Tech : ce que ça change pour votre PME en pratique",
        "Alternatives européennes à OpenAI et ChatGPT pour les entreprises françaises",
        "Comment Axion-IA.com intègre Claude (Anthropic) tout en protégeant vos données",
      ],
    },
    urlCible: "/fr/blog/ia-souveraine-alternatives-europeennes",
    canonicalParent: "/fr/blog/",
    source: "manuel",
    note: "P5. TOFU/MOFU fort intérêt 2026 post-AI Act. schema.org Article. Mention Claude/Anthropic possible.",
  },

  {
    keyword: "alternative européenne formation IA entreprise",
    intent: "comparatif",
    kbType: "comparison",
    module: "interventions-formations",
    cible: "pme",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "L'alternative européenne pour former votre entreprise à l'IA — sans dépendre des géants américains",
      metaTitle: "Alternative européenne formation IA entreprise",
      metaDescription:
        "Axion-IA.com est l'alternative franco-européenne aux formations IA américaines : formateurs en France, données en Europe, approche terrain.",
      h2Variants: [
        "Pourquoi les grandes formations IA américaines ne sont pas toujours adaptées aux PME françaises",
        "Ce que propose un spécialiste IA européen vs une plateforme de formation en ligne",
        "Axion-IA.com comme alternative : ce que vous gagnez concrètement",
      ],
    },
    urlCible: "/fr/blog/alternative-europeenne-formation-ia",
    canonicalParent: "/fr/blog/",
    source: "manuel",
    note: "P5. Comparatif MOFU. schema.org Article. Ne pas dénigrer nommément les concurrents — rester factuel.",
  },

  // ══════════════════════════════════════════════════════════════════════
  // POSITIONNEMENT 6 — SPÉCIALISTE ANTHROPIC / CLAUDE
  // Intent : transactionnel / informationnel
  // Module : implementation / codage-developpement
  // ══════════════════════════════════════════════════════════════════════

  {
    keyword: "intégrateur Claude Anthropic France entreprise",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Intégrez Claude d'Anthropic dans votre entreprise — avec un spécialiste en France",
      metaTitle: "Intégrateur Claude Anthropic France | Axion-IA.com",
      metaDescription:
        "Axion-IA.com intègre Claude (Anthropic) dans vos process métier : API Claude, agents IA, automatisation. Spécialiste Claude basé en France.",
      h2Variants: [
        "Pourquoi Claude d'Anthropic plutôt que ChatGPT pour votre entreprise",
        "Notre méthode d'intégration Claude API — de l'audit au déploiement en production",
        "Cas d'usage Claude en entreprise : ce que vous pouvez automatiser dès maintenant",
      ],
    },
    urlCible: "/fr/implementation/claude-anthropic",
    canonicalParent: "/fr/implementation/",
    source: "manuel",
    note: "P6. Longue traîne forte intention. Priorite 1 autorisé (niveau 3). schema.org Service. Lier vers /fr/stack-ia/claude.",
  },

  {
    keyword: "cabinet spécialiste Claude API France",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "codage-developpement",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Le spécialiste Claude API en France — intégration, agents, automatisation sur mesure",
      metaTitle: "Spécialiste Claude API France | Axion-IA.com",
      metaDescription:
        "Axion-IA.com, spécialiste français de Claude API : intégration, agents IA et automatisation sur mesure pour TPE, PME et ETI.",
      h2Variants: [
        "Claude API vs ChatGPT API : pourquoi Axion-IA.com a choisi Anthropic",
        "Ce qu'on peut construire avec Claude API — exemples techniques et métier",
        "Notre stack Claude API : de la simple intégration à l'agent IA multi-étapes",
      ],
    },
    urlCible: "/fr/codage-developpement/claude-api",
    canonicalParent: "/fr/codage-developpement/",
    source: "manuel",
    note: "P6. Différenciateur technique fort. Lier vers /fr/stack-ia/claude et /fr/implementation/claude-anthropic.",
  },

  {
    keyword: "formation Claude Anthropic entreprise France",
    intent: "transactionnel",
    kbType: "intervention_module",
    module: "interventions-formations",
    cible: "toutes-cibles",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Formez vos équipes à Claude d'Anthropic — atelier ou programme sur mesure en France",
      metaTitle: "Formation Claude Anthropic entreprise France | Axion-IA.com",
      metaDescription:
        "Axion-IA.com forme vos équipes à Claude (Anthropic) : prompting avancé, agents IA, cas d'usage métier. Formation sur site ou distanciel, en France.",
      h2Variants: [
        "Pourquoi former vos équipes à Claude spécifiquement — et pas seulement à l'IA en général",
        "Programme de formation Claude Anthropic : niveaux débutant, intermédiaire, avancé",
        "Ce que vos équipes maîtrisent à l'issue de la formation Claude Axion-IA.com",
      ],
    },
    urlCible: "/fr/interventions-formations/claude-anthropic",
    canonicalParent: "/fr/interventions-formations/",
    source: "manuel",
    note: "P6. schema.org Course. Lier vers /fr/stack-ia/claude.",
  },

  {
    keyword: "déploiement Claude API PME France",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "pme",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Déployez Claude API dans votre PME — de la configuration à la production, en moins de 8 semaines",
      metaTitle: "Déploiement Claude API PME France | Axion-IA.com",
      metaDescription:
        "Axion-IA.com déploie Claude API dans votre PME : intégration au SI, configuration des modèles, agents IA, tests et mise en production.",
      h2Variants: [
        "Les étapes d'un déploiement Claude API réussi en PME",
        "Intégrations courantes Claude API en PME : CRM, ERP, support, rédaction",
        "Coût et délai d'un déploiement Claude API — ce que vous devez savoir avant de commencer",
      ],
    },
    urlCible: "/fr/implementation/claude-anthropic",
    canonicalParent: "/fr/implementation/",
    source: "manuel",
    note: "P6. Longue traîne forte intention. Lier vers /fr/codage-developpement/claude-api.",
  },

  {
    keyword: "expert Anthropic Claude API France cabinet",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Faites appel à un expert Anthropic et Claude API en France",
      metaTitle: "Expert Anthropic Claude API France | Axion-IA.com",
      metaDescription:
        "Axion-IA.com, expert Anthropic et Claude API en France : intégration, développement d'agents, formation, audit de vos usages Claude.",
      h2Variants: [
        "Qu'est-ce qu'un « expert Anthropic » — compétences, certifications, expériences",
        "Les domaines où l'expertise Claude API d'Axion-IA.com fait la différence",
        "Audit de vos usages Claude existants — diagnostic et recommandations",
      ],
    },
    urlCible: "/fr/stack-ia/claude",
    canonicalParent: "/fr/stack-ia/",
    source: "manuel",
    note: "P6. Seed crédibilité expertise. Lier vers /fr/implementation/claude-anthropic.",
  },

  {
    keyword: "expert Claude API entreprise France",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "codage-developpement",
    cible: "toutes-cibles",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Un expert Claude API à votre service — conseil technique, développement, déploiement en entreprise",
      metaTitle: "Expert Claude API entreprise France | Axion-IA.com",
      metaDescription:
        "Axion-IA.com met à disposition des experts Claude API pour votre entreprise : architecture agents IA, optimisation prompts, intégration API, mise en",
      h2Variants: [
        "Ce qu'un expert Claude API fait concrètement pour votre projet",
        "Architecture d'agents Claude — les patterns utilisés par Axion-IA.com",
        "Comment choisir un expert Claude API : questions à poser, références à vérifier",
      ],
    },
    urlCible: "/fr/codage-developpement/claude-api",
    canonicalParent: "/fr/codage-developpement/",
    source: "manuel",
    note: "P6. Mirror de 'expert Anthropic' — couvre les deux lexiques de recherche.",
  },

  {
    keyword: "agence IA spécialiste Claude Anthropic France",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "transversal",
    cible: "toutes-cibles",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "L'agence IA spécialiste Claude & Anthropic en France — intégration, formation, développement sur mesure",
      metaTitle: "Agence IA spécialiste Claude Anthropic France | Axion-IA.com",
      metaDescription:
        "Axion-IA.com est l'agence IA française spécialisée sur Claude (Anthropic) : formation équipes, intégration API, agents IA, audit usages — PME et grands",
      h2Variants: [
        "Pourquoi Axion-IA.com a fait de Claude son LLM de référence",
        "Nos services Claude Anthropic — de la formation à l'intégration avancée",
        "Comparatif Claude vs GPT-4 vs Gemini — ce qui guide nos recommandations",
      ],
    },
    urlCible: "/fr/stack-ia/claude",
    canonicalParent: "/fr/stack-ia/",
    source: "manuel",
    note: "P6. BODY (niveau 2). Hub Anthropic/Claude. Seed pilier pour la sémantique spécialiste Claude.",
  },

  {
    keyword: "implémentation agents IA Claude Anthropic PME",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "codage-developpement",
    cible: "pme",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Implémentez vos premiers agents IA avec Claude d'Anthropic — en production en moins de 8 semaines",
      metaTitle: "Agents IA Claude Anthropic PME | Axion-IA.com",
      metaDescription:
        "Axion-IA.com développe et déploie vos agents IA sur Claude (Anthropic) : de la spec à la production, avec test, monitoring et documentation.",
      h2Variants: [
        "Qu'est-ce qu'un agent IA Claude — et ce qu'il peut faire pour votre PME",
        "Les 3 types d'agents IA les plus utiles en PME en 2026",
        "Notre méthode de développement agents Claude — spec, prototype, prod, monitoring",
      ],
    },
    urlCible: "/fr/codage-developpement/claude-api",
    canonicalParent: "/fr/codage-developpement/",
    source: "manuel",
    note: "P6. Longue traîne technique forte intention. Lier vers /fr/stack-ia/claude et /fr/implementation/claude-anthropic.",
  },

  {
    keyword: "audit usages Claude Anthropic entreprise",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "audit",
    cible: "pme",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Auditez vos usages Claude & Anthropic — optimisez vos prompts, vos coûts et votre conformité",
      metaTitle: "Audit usages Claude Anthropic entreprise | Axion-IA.com",
      metaDescription:
        "Axion-IA.com audite vos usages Claude (Anthropic) existants : qualité des prompts, coût API, sécurité, conformité RGPD, opportunités d'automatisation.",
      h2Variants: [
        "Pourquoi auditer ses usages Claude après 3 à 6 mois de déploiement",
        "Ce que l'audit Axion-IA.com analyse sur vos usages Claude existants",
        "Résultats types d'un audit usages Claude : optimisations identifiées et gains",
      ],
    },
    urlCible: "/fr/audit/claude-anthropic",
    canonicalParent: "/fr/audit/",
    source: "manuel",
    note: "P6. Seed audit spécifique Claude — complète le hub /fr/stack-ia/claude. schema.org Service.",
  },
];
