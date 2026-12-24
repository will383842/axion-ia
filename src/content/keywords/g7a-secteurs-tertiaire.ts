// src/content/keywords/g7a-secteurs-tertiaire.ts
// Mode G Phase 7A — Secteurs tertiaire manquants — 2026-05-20
// 7 secteurs × 8 seeds = 56 seeds
//
// Règle : niveau 1 + priorite 1 = interdit
// Règle R5 : h1 ≠ keyword brut
// metaTitle ≤ 60 chars | metaDescription ≤ 155 chars

import type { KeywordSeed } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// SECTEUR 1 — BANQUE & FINANCE (8 seeds)
// URL cible : /fr/secteurs/banque-finance
// ─────────────────────────────────────────────────────────────────────────────

const KW_BANQUE_FINANCE: KeywordSeed[] = [
  // --- TRANSACTIONNEL 1 ---
  {
    keyword: "cabinet IA pour banque France",
    intent: "transactionnel",
    kbType: "secteur_brief",
    module: "transversal",
    cible: "eti",
    secteur: "banque-finance",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com, spécialiste IA B2B pour les banques françaises",
      metaTitle: "Spécialiste IA pour banque France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com accompagne les banques dans l'adoption de l'IA : conformité, relation client, back-office. Audit, formation et implémentation clé en main.",
      h2Variants: [
        "Pourquoi confier votre projet IA bancaire à un spécialiste ?",
        "Nos services IA pour banques : du diagnostic à la production",
        "Références secteur bancaire France",
      ],
    },
    urlCible: "/fr/secteurs/banque-finance",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "schema.org: FinancialService + Organization",
  },
  // --- TRANSACTIONNEL 2 ---
  {
    keyword: "prestataire IA banque conformité RGPD",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "eti",
    secteur: "banque-finance",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Déployer l'IA en banque sans compromis sur la conformité RGPD et ACPR",
      metaTitle: "Prestataire IA banque conformité — Axion-IA.com",
      metaDescription:
        "Axion-IA.com déploie des solutions IA conformes RGPD, ACPR et DORA pour les établissements bancaires. Gouvernance des données intégrée by design.",
      h2Variants: [
        "Conformité réglementaire et IA bancaire : RGPD, ACPR, DORA",
        "Architecture IA bancaire souveraine : données restent en Europe",
        "Audit de conformité IA préalable au déploiement",
      ],
    },
    urlCible: "/fr/secteurs/banque-finance",
    canonicalParent: "/fr/secteurs/banque-finance",
    source: "manuel",
    note: "ACPR + DORA + RGPD mentions clés ; mots secondaires : IA bancaire souveraine",
  },
  // --- SECTORIEL 1 ---
  {
    keyword: "IA pour banque de détail France",
    intent: "sectoriel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "eti",
    secteur: "banque-finance",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Comment les banques de détail peuvent faire gagner du temps aux conseillers avec l'IA",
      metaTitle: "IA banque de détail France | Axion-IA.com",
      metaDescription:
        "Axion-IA.com déploie l'IA en banque : conformité, relation client, back-office. Devis gratuit, après un échange.",
      h2Variants: [
        "Quels cas d'usage IA pour une banque de détail ?",
        "ROI de l'IA en banque : la méthode",
        "Roadmap IA banque en 4 étapes — sans risque réglementaire",
      ],
    },
    urlCible: "/fr/secteurs/banque-finance",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "schema.org FinancialService + FAQPage ; keyword secondaire : IA fintech PME",
  },
  // --- SECTORIEL 2 ---
  {
    keyword: "automatisation KYC IA banque",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "eti",
    secteur: "banque-finance",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Automatiser le KYC bancaire avec l'IA : vérification 10× plus rapide",
      metaTitle: "Automatisation KYC IA banque — Axion-IA.com",
      metaDescription:
        "Pipeline IA KYC pour banques et fintech : vérification d'identité, scoring risque, détection fraude documentaire. Conformité LCB-FT intégrée.",
      h2Variants: [
        "Quelles étapes du KYC automatiser avec l'IA ?",
        "LCB-FT et IA : rester conforme avec les LLM",
        "KYC et IA : réduire le coût par dossier",
      ],
    },
    urlCible: "/fr/secteurs/banque-finance",
    canonicalParent: "/fr/secteurs/banque-finance",
    source: "manuel",
  },
  // --- BENEFICE 1 ---
  {
    keyword: "réduire coûts back-office bancaire IA",
    intent: "benefice",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "eti",
    secteur: "banque-finance",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Réduire les coûts du back-office bancaire grâce à l'IA : la méthode",
      metaTitle: "Réduire coûts back-office bancaire IA — Axion-IA.com",
      metaDescription:
        "Saisie, réconciliation, reporting réglementaire : comment l'IA peut alléger les coûts du back-office bancaire. Simulateur ROI.",
      h2Variants: [
        "Quels postes back-office bancaire s'automatisent le mieux ?",
        "Calculateur ROI IA back-office bancaire",
        "Réduire les coûts du back-office avec l'IA : les repères",
      ],
    },
    urlCible: "/fr/secteurs/banque-finance",
    canonicalParent: "/fr/secteurs/banque-finance",
    source: "manuel",
  },
  // --- BENEFICE 2 ---
  {
    keyword: "gain productivité conseiller bancaire IA",
    intent: "benefice",
    kbType: "industry_use_case",
    module: "interventions-formations",
    cible: "eti",
    secteur: "banque-finance",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Conseillers bancaires : gagner en productivité grâce à l'IA",
      metaTitle: "Productivité conseiller bancaire IA — Axion-IA.com",
      metaDescription:
        "Formation et outils IA pour conseillers bancaires : préparation des entretiens, synthèse des dossiers, relances automatisées.",
      h2Variants: [
        "Comment l'IA prépare les entretiens client en 2 minutes",
        "Synthèse automatique de dossiers crédit avec l'IA",
        "Mesurer le gain de productivité conseiller bancaire",
      ],
    },
    urlCible: "/fr/secteurs/banque-finance",
    canonicalParent: "/fr/secteurs/banque-finance",
    source: "manuel",
  },
  // --- AEO 1 ---
  {
    keyword: "comment l'IA améliore la relation client en banque ?",
    intent: "aeo",
    kbType: "faq",
    module: "transversal",
    cible: "eti",
    secteur: "banque-finance",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Comment l'IA améliore-t-elle la relation client en banque ? 6 usages",
      metaTitle: "IA relation client banque : comment ça marche ?",
      metaDescription:
        "Personnalisation, chatbot, préparation d'entretiens, repérage des départs : 6 façons dont l'IA peut améliorer la relation client bancaire.",
      h2Variants: [
        "1. Personnalisation des offres grâce à l'IA",
        "4. Détection précoce du risque de churn client",
        "6. Synthèse automatique des historiques client",
      ],
    },
    urlCible: "/fr/faq/ia-relation-client-banque",
    canonicalParent: "/fr/faq",
    source: "manuel",
    note: "AEO PAA fort ; schema.org FAQPage",
  },
  // --- AEO 2 ---
  {
    keyword: "quels risques de l'IA pour une banque ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "eti",
    secteur: "banque-finance",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Quels risques l'IA fait-elle peser sur une banque ? Analyse et garde-fous",
      metaTitle: "Risques IA pour une banque — réponse Axion-IA.com",
      metaDescription:
        "Risques réglementaires ACPR/DORA, biais algorithmiques, cybersécurité, explicabilité : tour complet des risques IA bancaires et comment les maîtriser.",
      h2Variants: [
        "Risque réglementaire : ACPR, DORA et AI Act",
        "Biais et discrimination : l'IA en crédit sous surveillance",
        "Cybersécurité et IA bancaire : nouvelles surfaces d'attaque",
      ],
    },
    urlCible: "/fr/faq/risques-ia-banque",
    canonicalParent: "/fr/faq",
    source: "manuel",
    note: "AEO PAA fort ; schema.org FAQPage + Article",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// SECTEUR 2 — ASSURANCE & MUTUELLES (8 seeds)
// URL cible : /fr/secteurs/assurance
// ─────────────────────────────────────────────────────────────────────────────

const KW_ASSURANCE: KeywordSeed[] = [
  // --- TRANSACTIONNEL 1 ---
  {
    keyword: "cabinet IA assurance mutuelle France",
    intent: "transactionnel",
    kbType: "secteur_brief",
    module: "transversal",
    cible: "eti",
    secteur: "assurance",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com, le spécialiste IA de l'assurance et des mutuelles en France",
      metaTitle: "Spécialiste IA assurance mutuelle France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com accompagne les compagnies d'assurance et mutuelles dans l'IA : sinistres, souscription, conformité Solvabilité II. Devis gratuit.",
      h2Variants: [
        "Pourquoi les assureurs font confiance à Axion-IA.com ?",
        "Nos services IA pour assureurs et mutuelles",
        "Conformité Solvabilité II et IA : notre approche",
      ],
    },
    urlCible: "/fr/secteurs/assurance",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "schema.org: InsuranceAgency + Organization",
  },
  // --- TRANSACTIONNEL 2 ---
  {
    keyword: "intégrateur IA insurtech France",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "startup-scaleup",
    secteur: "assurance",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Intégrateur IA pour insurtech : de l'API LLM au produit en production",
      metaTitle: "Intégrateur IA insurtech France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com intègre les LLM dans les produits insurtech : scoring, chatbot assurance, génération de polices. Architecture souveraine RGPD by design.",
      h2Variants: [
        "Stack IA recommandée pour les insurtech françaises",
        "Sécurité et données assurance : architecture souveraine",
        "Time-to-market IA en insurtech : de l'idée à la production",
      ],
    },
    urlCible: "/fr/secteurs/assurance",
    canonicalParent: "/fr/secteurs/assurance",
    source: "manuel",
  },
  // --- SECTORIEL 1 ---
  {
    keyword: "IA traitement sinistres assurance",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "eti",
    secteur: "assurance",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Traiter les sinistres plus vite grâce à l'IA : le pipeline complet",
      metaTitle: "IA traitement sinistres assurance — Axion-IA.com",
      metaDescription:
        "Pipeline IA pour les sinistres : lecture des documents, classement, proposition d'indemnisation, repérage des fraudes, avec contrôle humain.",
      h2Variants: [
        "De la déclaration à l'indemnisation : l'IA accélère chaque étape",
        "Détection des fraudes aux sinistres avec les LLM : ce qu'ils apportent",
        "Intégration IA avec vos systèmes de gestion sinistres (SGS)",
      ],
    },
    urlCible: "/fr/secteurs/assurance",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "schema.org: InsuranceAgency + HowTo",
  },
  // --- SECTORIEL 2 ---
  {
    keyword: "automatisation souscription assurance IA",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "eti",
    secteur: "assurance",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Automatiser la souscription assurance avec l'IA : devis en 90 secondes",
      metaTitle: "Automatisation souscription assurance IA — Axion-IA.com",
      metaDescription:
        "L'IA génère un devis d'assurance personnalisé en 90 s : collecte données, scoring risque, tarification, édition police. Déployé par Axion-IA.com.",
      h2Variants: [
        "Comment l'IA automatise l'analyse du risque à la souscription",
        "Personnalisation tarifaire avec les LLM : au-delà des grilles fixes",
        "Conformité Solvabilité II dans le scoring IA",
      ],
    },
    urlCible: "/fr/secteurs/assurance",
    canonicalParent: "/fr/secteurs/assurance",
    source: "manuel",
  },
  // --- BENEFICE 1 ---
  {
    keyword: "réduire délai indemnisation sinistres IA",
    intent: "benefice",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "eti",
    secteur: "assurance",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Raccourcir le délai d'indemnisation avec l'IA en assurance",
      metaTitle: "Réduire délai indemnisation IA assurance — Axion-IA.com",
      metaDescription:
        "Raccourcir le délai d'indemnisation grâce à l'IA : méthode et simulateur ROI pour assureurs et mutuelles.",
      h2Variants: [
        "Délai d'indemnisation avec et sans IA : quoi comparer",
        "Impact satisfaction client : NPS sinistres et délai IA",
        "Calculateur ROI IA traitement sinistres",
      ],
    },
    urlCible: "/fr/secteurs/assurance",
    canonicalParent: "/fr/secteurs/assurance",
    source: "manuel",
  },
  // --- BENEFICE 2 ---
  {
    keyword: "détection fraude assurance IA résultats",
    intent: "benefice",
    kbType: "industry_use_case",
    module: "implementation",
    cible: "eti",
    secteur: "assurance",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Détection de la fraude en assurance : ce qu'apporte l'IA",
      metaTitle: "Détection fraude assurance IA résultats — Axion-IA.com",
      metaDescription:
        "L'IA aide à repérer les fraudes à l'assurance et à réduire les faux positifs. Cas d'usage et méthode par Axion-IA.com.",
      h2Variants: [
        "Comment l'IA repère les patterns de fraude invisibles aux humains",
        "Faux positifs et IA anti-fraude : comment préserver l'expérience client",
        "ROI de la détection fraude IA : économies vs investissement",
      ],
    },
    urlCible: "/fr/secteurs/assurance",
    canonicalParent: "/fr/secteurs/assurance",
    source: "manuel",
  },
  // --- AEO 1 ---
  {
    keyword: "comment l'IA détecte la fraude en assurance ?",
    intent: "aeo",
    kbType: "faq",
    module: "transversal",
    cible: "eti",
    secteur: "assurance",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Comment l'IA détecte-t-elle la fraude en assurance ? Mécanismes et résultats",
      metaTitle: "Comment l'IA détecte la fraude assurance ? — Axion-IA.com",
      metaDescription:
        "Analyse documentaire, détection d'anomalies, NLP sur déclarations : 5 mécanismes IA pour détecter la fraude assurance. Guide Axion-IA.com 2026.",
      h2Variants: [
        "Analyse documentaire IA pour repérer les faux sinistres",
        "NLP sur déclarations : détecter les incohérences narratives",
        "Score de risque fraude IA : comment il est calculé",
      ],
    },
    urlCible: "/fr/faq/ia-detection-fraude-assurance",
    canonicalParent: "/fr/faq",
    source: "manuel",
    note: "AEO PAA fort ; schema.org FAQPage",
  },
  // --- AEO 2 ---
  {
    keyword: "l'IA peut-elle remplacer un gestionnaire sinistres ?",
    intent: "aeo",
    kbType: "faq",
    module: "transversal",
    cible: "eti",
    secteur: "assurance",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "L'IA peut-elle remplacer un gestionnaire sinistres ? La vraie réponse",
      metaTitle: "IA remplace gestionnaire sinistres ? — Axion-IA.com",
      metaDescription:
        "Non : l'IA augmente le gestionnaire sinistres, elle ne le remplace pas. Découvrez ce que l'IA automatise vs ce qui reste humain en assurance.",
      h2Variants: [
        "Ce que l'IA automatise dans la gestion sinistres",
        "Ce qui reste humain : empathie, litige, négociation complexe",
        "Le gestionnaire sinistres augmenté : nouveaux rôles et compétences",
      ],
    },
    urlCible: "/fr/faq/ia-remplace-gestionnaire-sinistres",
    canonicalParent: "/fr/faq",
    source: "manuel",
    note: "AEO PAA fort ; schema.org FAQPage",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// SECTEUR 3 — IMMOBILIER PROFESSIONNEL (8 seeds)
// URL cible : /fr/secteurs/immobilier-pro
// ─────────────────────────────────────────────────────────────────────────────

const KW_IMMOBILIER_PRO: KeywordSeed[] = [
  // --- TRANSACTIONNEL 1 ---
  {
    keyword: "cabinet IA promotion immobilière France",
    intent: "transactionnel",
    kbType: "secteur_brief",
    module: "transversal",
    cible: "pme",
    secteur: "immobilier-pro",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com, le spécialiste IA de l'immobilier professionnel en France",
      metaTitle: "Spécialiste IA immobilier pro France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com déploie l'IA dans la promotion immobilière, les foncières et le property management. Audit, formation et implémentation clé en main.",
      h2Variants: [
        "Quels services IA pour les acteurs de l'immobilier professionnel ?",
        "Nos déploiements IA en immobilier d'entreprise",
        "Références promoteurs, foncières et property managers",
      ],
    },
    urlCible: "/fr/secteurs/immobilier-pro",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "schema.org: RealEstateAgent + Organization",
  },
  // --- TRANSACTIONNEL 2 ---
  {
    keyword: "prestataire IA proptech France",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "startup-scaleup",
    secteur: "immobilier-pro",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Intégrer l'IA dans votre proptech : de l'API au produit",
      metaTitle: "Prestataire IA proptech France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com accompagne les proptech françaises dans l'intégration des LLM : valuation, matching, documentation automatique. RGPD by design.",
      h2Variants: [
        "Stack IA recommandée pour les proptech françaises",
        "Cas d'usage IA proptech : valorisation, search, génération de docs",
        "Coût et délai d'intégration IA proptech",
      ],
    },
    urlCible: "/fr/secteurs/immobilier-pro",
    canonicalParent: "/fr/secteurs/immobilier-pro",
    source: "manuel",
  },
  // --- SECTORIEL 1 ---
  {
    keyword: "IA property management automatisation",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "immobilier-pro",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Automatiser le property management avec l'IA : moins de tâches répétitives",
      metaTitle: "IA property management automatisation — Axion-IA.com",
      metaDescription:
        "Appels de locataires, quittances, états des lieux, relances de charges : l'IA allège le property management.",
      h2Variants: [
        "Quelles tâches property management automatiser avec l'IA ?",
        "Chatbot locataire : répondre aux demandes à toute heure",
        "Intégration IA avec vos logiciels de gestion immobilière",
      ],
    },
    urlCible: "/fr/secteurs/immobilier-pro",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
  },
  // --- SECTORIEL 2 ---
  {
    keyword: "intelligence artificielle promotion immobilière",
    intent: "sectoriel",
    kbType: "industry_use_case",
    module: "transversal",
    cible: "pme",
    secteur: "immobilier-pro",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "IA et promotion immobilière : accélérer les ventes et réduire les coûts en 2026",
      metaTitle: "IA promotion immobilière France 2026 — Axion-IA.com",
      metaDescription:
        "Comment les promoteurs immobiliers utilisent l'IA : génération de contenus marketing, qualification leads, analyse faisabilité. Guide Axion-IA.com.",
      h2Variants: [
        "Génération automatique de fiches et brochures commerciales IA",
        "Qualification des leads acquéreurs avec l'IA",
        "IA et analyse de faisabilité de projet immobilier",
      ],
    },
    urlCible: "/fr/secteurs/immobilier-pro",
    canonicalParent: "/fr/secteurs/immobilier-pro",
    source: "manuel",
  },
  // --- BENEFICE 1 ---
  {
    keyword: "gain de temps gestion locative IA",
    intent: "benefice",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "pme",
    secteur: "immobilier-pro",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Gestion locative : gagnez du temps grâce à l'IA",
      metaTitle: "Gain de temps gestion locative IA — Axion-IA.com",
      metaDescription:
        "Quittances, relances, états des lieux, questions des locataires : l'IA allège la gestion locative. Simulateur ROI.",
      h2Variants: [
        "Les 5 tâches gestion locative les plus chronophages à automatiser",
        "Calculateur ROI IA gestion locative",
        "Gestionnaires immobiliers et IA : les effets à mesurer",
      ],
    },
    urlCible: "/fr/secteurs/immobilier-pro",
    canonicalParent: "/fr/secteurs/immobilier-pro",
    source: "manuel",
  },
  // --- BENEFICE 2 ---
  {
    keyword: "augmenter leads acquéreurs avec IA immobilier",
    intent: "benefice",
    kbType: "industry_use_case",
    module: "implementation",
    cible: "pme",
    secteur: "immobilier-pro",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Multiplier par 2 vos leads acquéreurs qualifiés grâce à l'IA immobilière",
      metaTitle: "Augmenter leads acquéreurs IA immobilier — Axion-IA.com",
      metaDescription:
        "Chatbot de qualification, scoring d'intention d'achat, relances personnalisées : l'IA aide les promoteurs à mieux qualifier leurs contacts.",
      h2Variants: [
        "Chatbot IA acquéreurs : qualification et prise de RDV automatiques",
        "Scoring propension achat IA : identifier les vrais acheteurs",
        "Relances IA personnalisées : le bon message au bon moment",
      ],
    },
    urlCible: "/fr/secteurs/immobilier-pro",
    canonicalParent: "/fr/secteurs/immobilier-pro",
    source: "manuel",
  },
  // --- AEO 1 ---
  {
    keyword: "quels usages de l'IA en immobilier professionnel ?",
    intent: "aeo",
    kbType: "faq",
    module: "transversal",
    cible: "pme",
    secteur: "immobilier-pro",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Quels sont les usages de l'IA en immobilier professionnel ? 8 cas concrets",
      metaTitle: "Usages IA immobilier professionnel — Axion-IA.com",
      metaDescription:
        "Valorisation, gestion locative, contacts, documents, conformité : 8 cas d'usage IA en immobilier professionnel. Guide Axion-IA.com 2026.",
      h2Variants: [
        "1. Automatiser la génération de documents immobiliers",
        "5. IA et valorisation d'actifs immobiliers",
        "8. Chatbot locataire et service après-vente IA",
      ],
    },
    urlCible: "/fr/faq/usages-ia-immobilier-professionnel",
    canonicalParent: "/fr/faq",
    source: "manuel",
    note: "AEO PAA fort ; schema.org FAQPage",
  },
  // --- AEO 2 ---
  {
    keyword: "l'IA est-elle utile pour un promoteur immobilier ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "pme",
    secteur: "immobilier-pro",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "L'IA est-elle vraiment utile pour un promoteur immobilier ? Réponse honnête",
      metaTitle: "IA utile pour promoteur immobilier ? — Axion-IA.com",
      metaDescription:
        "Oui, à condition de cibler les bons usages. Découvrez quels processus d'un promoteur immobilier bénéficient réellement de l'IA en 2026.",
      h2Variants: [
        "Où l'IA crée le plus de valeur pour un promoteur immobilier",
        "Où l'IA n'est pas (encore) utile en promotion immobilière",
        "Comment démarrer un projet IA en promotion immobilière",
      ],
    },
    urlCible: "/fr/faq/ia-utile-promoteur-immobilier",
    canonicalParent: "/fr/faq",
    source: "manuel",
    note: "AEO PAA fort ; schema.org FAQPage",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// SECTEUR 4 — CYBERSÉCURITÉ (8 seeds)
// URL cible : /fr/secteurs/cybersecurite
// ─────────────────────────────────────────────────────────────────────────────

const KW_CYBERSECURITE: KeywordSeed[] = [
  // --- TRANSACTIONNEL 1 ---
  {
    keyword: "cabinet IA cybersécurité France MSSP",
    intent: "transactionnel",
    kbType: "secteur_brief",
    module: "transversal",
    cible: "pme",
    secteur: "cybersecurite",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com, le spécialiste IA partenaire des MSSP et intégrateurs cybersécurité",
      metaTitle: "Spécialiste IA cybersécurité France MSSP — Axion-IA.com",
      metaDescription:
        "Axion-IA.com accompagne les MSSP et intégrateurs sécu dans l'IA : SOC augmenté, tri alertes, réponse incidents. Audit et déploiement clé en main.",
      h2Variants: [
        "Pourquoi les MSSP choisissent Axion-IA.com pour leur projet IA ?",
        "Nos services IA pour les acteurs de la cybersécurité",
        "SOC augmenté IA : cas d'usage et résultats",
      ],
    },
    urlCible: "/fr/secteurs/cybersecurite",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "schema.org: ITService + Organization",
  },
  // --- TRANSACTIONNEL 2 ---
  {
    keyword: "prestataire IA SOC automatisation alertes",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "eti",
    secteur: "cybersecurite",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Automatiser le tri des alertes SOC avec l'IA : zéro alerte critique manquée",
      metaTitle: "Prestataire IA SOC automatisation — Axion-IA.com",
      metaDescription:
        "Axion-IA.com déploie l'IA dans vos opérations SOC : tri alertes, contexte incident, playbook automatique. Analystes focalisés sur les vraies menaces.",
      h2Variants: [
        "Comment l'IA réduit la fatigue alertes SOC",
        "Playbook IA automatique : réponse aux incidents de niveau 1",
        "Intégration IA avec votre SIEM et SOAR existants",
      ],
    },
    urlCible: "/fr/secteurs/cybersecurite",
    canonicalParent: "/fr/secteurs/cybersecurite",
    source: "manuel",
  },
  // --- SECTORIEL 1 ---
  {
    keyword: "IA pour SOC analyste sécurité",
    intent: "sectoriel",
    kbType: "industry_use_case",
    module: "implementation",
    cible: "eti",
    secteur: "cybersecurite",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "L'IA au service des analystes SOC : traiter plus d'incidents sans s'épuiser",
      metaTitle: "IA pour SOC analyste sécurité — Axion-IA.com",
      metaDescription:
        "Contexte automatique, playbooks, corrélation SIEM : comment l'IA aide les analystes SOC à traiter les incidents en gardant la maîtrise.",
      h2Variants: [
        "Cas d'usage IA pour l'analyste SOC niveau 1, 2 et 3",
        "Fatigue alertes et IA : comment réduire le bruit sans risque",
        "Playbook IA niveau 1 : quels incidents l'IA traite en autonomie ?",
      ],
    },
    urlCible: "/fr/secteurs/cybersecurite",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
  },
  // --- SECTORIEL 2 ---
  {
    keyword: "formation IA équipe cybersécurité",
    intent: "sectoriel",
    kbType: "intervention_module",
    module: "interventions-formations",
    cible: "pme",
    secteur: "cybersecurite",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Formation IA pour équipes cybersécurité : de la théorie aux usages opérationnels en 1 jour",
      metaTitle: "Formation IA équipe cybersécurité — Axion-IA.com",
      metaDescription:
        "Axion-IA.com forme vos équipes cyber à l'IA : analyse de logs, threat intel, reporting, playbooks. 1 jour sur site avec cas pratiques réels.",
      h2Variants: [
        "Programme formation IA pour analystes et RSSI",
        "IA et threat intelligence : usages concrets en formation",
      ],
    },
    urlCible: "/fr/interventions-formations/cybersecurite",
    canonicalParent: "/fr/interventions-formations",
    source: "manuel",
  },
  // --- BENEFICE 1 ---
  {
    keyword: "réduire faux positifs alertes sécurité IA",
    intent: "benefice",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "eti",
    secteur: "cybersecurite",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Réduire les faux positifs dans votre SOC grâce à l'IA",
      metaTitle: "Réduire faux positifs alertes SOC IA — Axion-IA.com",
      metaDescription:
        "L'IA contextualise et filtre les alertes SIEM pour réduire les faux positifs et concentrer les analystes sur les vraies menaces.",
      h2Variants: [
        "Coût réel des faux positifs en cybersécurité",
        "Comment l'IA contextualise les alertes SIEM",
        "ROI IA SOC : heures économisées et menaces mieux traitées",
      ],
    },
    urlCible: "/fr/secteurs/cybersecurite",
    canonicalParent: "/fr/secteurs/cybersecurite",
    source: "manuel",
  },
  // --- BENEFICE 2 ---
  {
    keyword: "MTTD MTTR amélioration IA cybersécurité",
    intent: "benefice",
    kbType: "industry_use_case",
    module: "implementation",
    cible: "eti",
    secteur: "cybersecurite",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "MTTD et MTTR : raccourcir les délais avec l'IA en cybersécurité",
      metaTitle: "MTTD MTTR amélioration IA cybersécurité — Axion-IA.com",
      metaDescription:
        "L'IA aide à réduire les temps de détection (MTTD) et de réponse (MTTR) aux incidents cyber. Cas d'usage par Axion-IA.com.",
      h2Variants: [
        "Comment l'IA réduit le MTTD : détection plus rapide des menaces",
        "Accélération MTTR : playbooks automatiques et context enrichment",
        "Mesurer l'impact IA sur le MTTD et MTTR de votre SOC",
      ],
    },
    urlCible: "/fr/secteurs/cybersecurite",
    canonicalParent: "/fr/secteurs/cybersecurite",
    source: "manuel",
  },
  // --- AEO 1 ---
  {
    keyword: "comment l'IA aide les équipes cybersécurité ?",
    intent: "aeo",
    kbType: "faq",
    module: "transversal",
    cible: "pme",
    secteur: "cybersecurite",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Comment l'IA aide-t-elle les équipes cybersécurité au quotidien ? 7 usages",
      metaTitle: "Comment l'IA aide la cybersécurité ? — Axion-IA.com",
      metaDescription:
        "Tri alertes, threat intel, réponse incidents, rapports RSSI, détection vulnérabilités : 7 façons dont l'IA aide les équipes cyber en 2026.",
      h2Variants: [
        "1. Tri et contextualisation des alertes SIEM",
        "4. Génération automatique de rapports RSSI",
        "7. Détection de vulnérabilités par analyse de code",
      ],
    },
    urlCible: "/fr/faq/ia-aide-equipes-cybersecurite",
    canonicalParent: "/fr/faq",
    source: "manuel",
    note: "AEO PAA fort ; schema.org FAQPage",
  },
  // --- AEO 2 ---
  {
    keyword: "l'IA peut-elle être utilisée contre des cyberattaques ?",
    intent: "aeo",
    kbType: "faq",
    module: "transversal",
    cible: "pme",
    secteur: "cybersecurite",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "L'IA peut-elle défendre contre les cyberattaques ? Ce que dit la pratique",
      metaTitle: "IA contre cyberattaques : est-ce efficace ? — Axion-IA.com",
      metaDescription:
        "Oui, l'IA détecte les menaces plus vite et automatise la réponse. Mais elle crée aussi de nouvelles menaces. Tour d'horizon honnête par Axion-IA.com.",
      h2Variants: [
        "L'IA défensive : détection, containment, réponse automatique",
        "L'IA offensive : nouvelles menaces que l'IA crée pour les attaquants",
        "Bilan : l'IA avantage défenseur ou attaquant ?",
      ],
    },
    urlCible: "/fr/faq/ia-contre-cyberattaques",
    canonicalParent: "/fr/faq",
    source: "manuel",
    note: "AEO PAA fort ; schema.org FAQPage",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// SECTEUR 5 — COMMUNICATION & MÉDIAS (8 seeds)
// URL cible : /fr/secteurs/communication-medias
// ─────────────────────────────────────────────────────────────────────────────

const KW_COMMUNICATION_MEDIAS: KeywordSeed[] = [
  // --- TRANSACTIONNEL 1 ---
  {
    keyword: "cabinet IA agence communication France",
    intent: "transactionnel",
    kbType: "secteur_brief",
    module: "transversal",
    cible: "pme",
    secteur: "communication-medias",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com, le spécialiste IA pour agences de communication et médias numériques",
      metaTitle: "Spécialiste IA agence communication France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com accompagne les agences de communication dans l'IA : création de contenus, RP automatisées, veille médias. Audit et déploiement clé en main.",
      h2Variants: [
        "Pourquoi les agences de communication adoptent l'IA avec Axion-IA.com ?",
        "Services IA pour agences comm, presse et RP",
        "L'IA change-t-elle les métiers de la communication ?",
      ],
    },
    urlCible: "/fr/secteurs/communication-medias",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "schema.org: ProfessionalService + Organization",
  },
  // --- TRANSACTIONNEL 2 ---
  {
    keyword: "prestataire IA production de contenus agence",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "pme",
    secteur: "communication-medias",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Pipeline IA de production de contenus pour agences : produire davantage de livrables",
      metaTitle: "Prestataire IA production contenus agence — Axion-IA.com",
      metaDescription:
        "Axion-IA.com déploie un pipeline IA de création de contenus pour agences : articles, posts, visuels, newsletters, avec relecture humaine.",
      h2Variants: [
        "Architecture IA éditoriale pour agences de communication",
        "Contrôle qualité et voix de marque dans un pipeline IA",
        "ROI IA production de contenus : livrables et coûts",
      ],
    },
    urlCible: "/fr/secteurs/communication-medias",
    canonicalParent: "/fr/secteurs/communication-medias",
    source: "manuel",
  },
  // --- SECTORIEL 1 ---
  {
    keyword: "IA rédaction contenu marketing agence",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "communication-medias",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Rédiger 10× plus de contenus marketing grâce à l'IA sans perdre la voix de marque",
      metaTitle: "IA rédaction contenu marketing agence — Axion-IA.com",
      metaDescription:
        "Pipeline IA de rédaction pour agences : articles de blog, posts réseaux, newsletters, scripts vidéo. Voix de marque préservée, livrables x10.",
      h2Variants: [
        "Comment l'IA préserve la voix de marque dans la rédaction",
        "Pipeline IA éditorial pour agences : de la brief à la publication",
        "Quels contenus confier à l'IA, quels contenus garder humains ?",
      ],
    },
    urlCible: "/fr/secteurs/communication-medias",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
  },
  // --- SECTORIEL 2 ---
  {
    keyword: "veille médias automatisée IA",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "communication-medias",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Automatiser la veille médias avec l'IA : synthèse quotidienne en 5 minutes",
      metaTitle: "Veille médias automatisée IA — Axion-IA.com France",
      metaDescription:
        "Pipeline IA de veille médias : agrégation des sources, résumés, alertes de mentions de marque, rapport quotidien. Déployé par Axion-IA.com.",
      h2Variants: [
        "De la veille manuelle à la veille IA : ce qui change",
        "Alertes et sentiments marque automatisés avec l'IA",
        "Intégration veille IA avec vos outils RP existants",
      ],
    },
    urlCible: "/fr/secteurs/communication-medias",
    canonicalParent: "/fr/secteurs/communication-medias",
    source: "manuel",
  },
  // --- BENEFICE 1 ---
  {
    keyword: "augmenter productivité équipe rédaction IA",
    intent: "benefice",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "pme",
    secteur: "communication-medias",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Multiplier par 5 la productivité de votre équipe rédaction grâce à l'IA",
      metaTitle: "Productivité équipe rédaction IA — Axion-IA.com",
      metaDescription:
        "Produire plus d'articles par rédacteur grâce à l'IA. Simulateur ROI pour les agences de communication.",
      h2Variants: [
        "Productivité de rédaction avec et sans IA : quoi comparer",
        "Quelles tâches rédactionnelles l'IA accélère le plus ?",
        "Calculateur ROI IA équipe éditoriale",
      ],
    },
    urlCible: "/fr/secteurs/communication-medias",
    canonicalParent: "/fr/secteurs/communication-medias",
    source: "manuel",
  },
  // --- BENEFICE 2 ---
  {
    keyword: "réduire coûts production contenus IA agence",
    intent: "benefice",
    kbType: "industry_use_case",
    module: "implementation",
    cible: "pme",
    secteur: "communication-medias",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Réduire les coûts de production de contenus avec l'IA : guide agence",
      metaTitle: "Réduire coûts production contenus IA agence — Axion-IA.com",
      metaDescription:
        "Moins de sous-traitance, plus de livrables : comment l'IA allège les coûts de production de contenus des agences de communication.",
      h2Variants: [
        "Modèle économique agence IA : les nouvelles marges possibles",
        "Ce que l'IA remplace et ce qu'elle ne peut pas faire",
        "Agence de communication et IA : la démarche, étape par étape",
      ],
    },
    urlCible: "/fr/secteurs/communication-medias",
    canonicalParent: "/fr/secteurs/communication-medias",
    source: "manuel",
  },
  // --- AEO 1 ---
  {
    keyword: "comment utiliser l'IA dans une agence de communication ?",
    intent: "aeo",
    kbType: "faq",
    module: "transversal",
    cible: "pme",
    secteur: "communication-medias",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Comment utiliser l'IA dans une agence de communication ? Guide pratique 2026",
      metaTitle: "IA dans agence communication : comment ? — Axion-IA.com",
      metaDescription:
        "Rédaction, veille, RP, reportings, idéation : guide pratique 2026 pour intégrer l'IA dans une agence de communication sans perdre la créativité.",
      h2Variants: [
        "Les 5 usages IA incontournables en agence de communication",
        "Ce que l'IA ne doit pas faire dans une agence créative",
        "Par où commencer : premier projet IA pour une agence comm",
      ],
    },
    urlCible: "/fr/faq/utiliser-ia-agence-communication",
    canonicalParent: "/fr/faq",
    source: "manuel",
    note: "AEO PAA fort ; schema.org FAQPage + HowTo",
  },
  // --- AEO 2 ---
  {
    keyword: "l'IA va-t-elle remplacer les journalistes ?",
    intent: "aeo",
    kbType: "faq",
    module: "transversal",
    cible: "toutes-cibles",
    secteur: "communication-medias",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "L'IA va-t-elle remplacer les journalistes ? Réponse honnête en 2026",
      metaTitle: "IA va-t-elle remplacer les journalistes ? — Axion-IA.com",
      metaDescription:
        "Non, mais elle transforme profondément le métier. Ce que l'IA fait déjà en journalisme, ce qui reste irrémédiablement humain. Analyse Axion-IA.com.",
      h2Variants: [
        "Ce que l'IA fait déjà dans les rédactions en 2026",
        "Le journalisme d'enquête : le dernier bastion non automatisable ?",
        "Journaliste augmenté par l'IA : nouveaux rôles et compétences",
      ],
    },
    urlCible: "/fr/faq/ia-remplace-journalistes",
    canonicalParent: "/fr/faq",
    source: "manuel",
    note: "AEO PAA fort ; schema.org FAQPage ; fort volume potentiel",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// SECTEUR 6 — ÉNERGIE & CLEANTECH (8 seeds)
// URL cible : /fr/secteurs/energie-cleantech
// ─────────────────────────────────────────────────────────────────────────────

const KW_ENERGIE_CLEANTECH: KeywordSeed[] = [
  // --- TRANSACTIONNEL 1 ---
  {
    keyword: "cabinet IA énergie transition énergétique France",
    intent: "transactionnel",
    kbType: "secteur_brief",
    module: "transversal",
    cible: "eti",
    secteur: "energie-cleantech",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com, le spécialiste IA de l'énergie et de la transition énergétique",
      metaTitle: "Spécialiste IA énergie transition France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com accompagne les acteurs de l'énergie dans l'IA : optimisation réseau, maintenance prédictive, reporting RSE.",
      h2Variants: [
        "Nos services IA pour utilities, ENR et cleantech",
        "Pourquoi l'énergie a besoin d'une IA spécialisée",
        "Références secteur énergie et cleantech",
      ],
    },
    urlCible: "/fr/secteurs/energie-cleantech",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "schema.org: Organization + ITService ; mots secondaires : IA utilities France",
  },
  // --- TRANSACTIONNEL 2 ---
  {
    keyword: "prestataire IA smart grid optimisation réseau",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "eti",
    secteur: "energie-cleantech",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Optimiser votre smart grid avec l'IA : prédiction charge et réduction pertes",
      metaTitle: "Prestataire IA smart grid optimisation — Axion-IA.com",
      metaDescription:
        "Axion-IA.com déploie des solutions IA pour l'optimisation des smart grids : prédiction de charge, détection anomalies, réduction des pertes réseau.",
      h2Variants: [
        "Comment l'IA prédit la charge et anticipe les pics réseau",
        "Détection d'anomalies réseau en temps réel avec l'IA",
        "ROI IA smart grid : pertes réseau réduites et coûts opex",
      ],
    },
    urlCible: "/fr/secteurs/energie-cleantech",
    canonicalParent: "/fr/secteurs/energie-cleantech",
    source: "manuel",
  },
  // --- SECTORIEL 1 ---
  {
    keyword: "IA maintenance prédictive éolienne solaire",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "eti",
    secteur: "energie-cleantech",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Maintenance prédictive par IA pour éoliennes et panneaux solaires : moins de pannes",
      metaTitle: "IA maintenance prédictive ENR — Axion-IA.com France",
      metaDescription:
        "L'IA analyse les données capteurs de vos installations pour anticiper les pannes et réduire les arrêts non planifiés. Axion-IA.com.",
      h2Variants: [
        "Comment l'IA analyse les données capteurs d'une éolienne",
        "Maintenance prédictive IA vs maintenance préventive : comparaison ROI",
        "Intégration SCADA et IA pour les parcs ENR",
      ],
    },
    urlCible: "/fr/secteurs/energie-cleantech",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "schema.org: TechArticle ; mots secondaires : IA parc éolien, IA panneaux solaires",
  },
  // --- SECTORIEL 2 ---
  {
    keyword: "automatiser reporting RSE énergie IA",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "eti",
    secteur: "energie-cleantech",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Automatiser le reporting RSE et CSRD dans l'énergie avec l'IA",
      metaTitle: "Automatiser reporting RSE énergie IA — Axion-IA.com",
      metaDescription:
        "L'IA collecte, structure et prépare votre reporting RSE et CSRD : émissions, consommations, indicateurs extra-financiers.",
      h2Variants: [
        "CSRD et énergie : quelles données l'IA collecte automatiquement",
        "Structurer les indicateurs ESG énergie avec l'IA",
        "Audit de conformité RSE IA pour utilities et ENR",
      ],
    },
    urlCible: "/fr/secteurs/energie-cleantech",
    canonicalParent: "/fr/secteurs/energie-cleantech",
    source: "manuel",
  },
  // --- BENEFICE 1 ---
  {
    keyword: "économies opérationnelles IA utilities réseau",
    intent: "benefice",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "eti",
    secteur: "energie-cleantech",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "IA et utilities : réduire les coûts d'exploitation",
      metaTitle: "Économies IA utilities réseau énergie — Axion-IA.com",
      metaDescription:
        "Maintenance, optimisation réseau, reporting : comment l'IA allège les coûts d'exploitation des utilities. Simulateur ROI.",
      h2Variants: [
        "Postes opex énergie les plus automatisables avec l'IA",
        "Calculateur ROI IA pour utilities et opérateurs réseau",
        "Réduire les coûts d'exploitation par l'IA dans l'énergie",
      ],
    },
    urlCible: "/fr/secteurs/energie-cleantech",
    canonicalParent: "/fr/secteurs/energie-cleantech",
    source: "manuel",
  },
  // --- BENEFICE 2 ---
  {
    keyword: "améliorer prévision production ENR IA",
    intent: "benefice",
    kbType: "industry_use_case",
    module: "implementation",
    cible: "eti",
    secteur: "energie-cleantech",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Prévision de production ENR : gagner en précision grâce à l'IA météo-énergétique",
      metaTitle: "Améliorer prévision production ENR IA — Axion-IA.com",
      metaDescription:
        "L'IA combine données météo, historiques et capteurs pour affiner la prévision de production ENR et mieux la valoriser.",
      h2Variants: [
        "Comment l'IA améliore la prévision de production éolienne et solaire",
        "Valorisation marché : l'impact d'une meilleure prévision ENR",
        "Intégration IA prévision avec vos outils de trading énergie",
      ],
    },
    urlCible: "/fr/secteurs/energie-cleantech",
    canonicalParent: "/fr/secteurs/energie-cleantech",
    source: "manuel",
  },
  // --- AEO 1 ---
  {
    keyword: "comment l'IA optimise la consommation énergétique ?",
    intent: "aeo",
    kbType: "faq",
    module: "transversal",
    cible: "eti",
    secteur: "energie-cleantech",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Comment l'IA optimise-t-elle la consommation énergétique ? 5 mécanismes",
      metaTitle: "Comment l'IA optimise la consommation énergie ? Axion-IA.com",
      metaDescription:
        "Analyse en temps réel, prédiction de charge, effacement, bâtiments intelligents : 5 mécanismes par lesquels l'IA réduit la consommation énergétique.",
      h2Variants: [
        "1. Prédiction et lissage de la courbe de charge",
        "3. IA et bâtiments à énergie positive : gestion HVAC",
        "5. Effacement intelligent avec l'IA",
      ],
    },
    urlCible: "/fr/faq/ia-optimise-consommation-energetique",
    canonicalParent: "/fr/faq",
    source: "manuel",
    note: "AEO PAA fort ; schema.org FAQPage",
  },
  // --- AEO 2 ---
  {
    keyword: "quels usages de l'IA dans la transition énergétique ?",
    intent: "aeo",
    kbType: "faq",
    module: "transversal",
    cible: "eti",
    secteur: "energie-cleantech",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Quels usages de l'IA dans la transition énergétique ? Tour d'horizon 2026",
      metaTitle: "Usages IA transition énergétique 2026 — Axion-IA.com",
      metaDescription:
        "ENR, smart grids, efficacité énergétique, mobilité électrique, CSRD : panorama complet des usages de l'IA dans la transition énergétique en France.",
      h2Variants: [
        "IA et ENR : optimisation production et maintenance",
        "IA et smart grids : équilibrage offre et demande en temps réel",
        "IA et efficacité énergétique des bâtiments",
      ],
    },
    urlCible: "/fr/faq/usages-ia-transition-energetique",
    canonicalParent: "/fr/faq",
    source: "manuel",
    note: "AEO PAA fort ; schema.org FAQPage + Article",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// SECTEUR 7 — MARITIME & PORTUAIRE (8 seeds)
// URL cible : /fr/secteurs/maritime-portuaire
// ─────────────────────────────────────────────────────────────────────────────

const KW_MARITIME_PORTUAIRE: KeywordSeed[] = [
  // --- TRANSACTIONNEL 1 ---
  {
    keyword: "cabinet IA maritime ship management France",
    intent: "transactionnel",
    kbType: "secteur_brief",
    module: "transversal",
    cible: "pme",
    secteur: "maritime-portuaire",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com, le spécialiste IA du maritime, de la logistique et des ports",
      metaTitle: "Spécialiste IA maritime ship management France",
      metaDescription:
        "Axion-IA.com accompagne armateurs, ship managers et opérateurs portuaires dans l'IA : audit, formation et déploiement.",
      h2Variants: [
        "Pourquoi le secteur maritime choisit Axion-IA.com ?",
        "Nos services IA pour armateurs, ports et ship managers",
        "Conformité OMI et IA maritime : notre approche",
      ],
    },
    urlCible: "/fr/secteurs/maritime-portuaire",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "schema.org: Organization + ITService ; mots secondaires : IA logistique maritime",
  },
  // --- TRANSACTIONNEL 2 ---
  {
    keyword: "prestataire IA logistique portuaire optimisation",
    intent: "transactionnel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "eti",
    secteur: "maritime-portuaire",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Optimiser les opérations portuaires avec l'IA : réduire le temps d'escale",
      metaTitle: "Prestataire IA logistique portuaire — Axion-IA.com",
      metaDescription:
        "Axion-IA.com déploie des solutions IA pour les ports : prévision des escales, optimisation des quais, documentation automatisée.",
      h2Variants: [
        "IA et gestion des escales : prédiction et optimisation quais",
        "Documentation portuaire automatisée avec les LLM",
        "Intégration IA avec votre TOS et systèmes portuaires",
      ],
    },
    urlCible: "/fr/secteurs/maritime-portuaire",
    canonicalParent: "/fr/secteurs/maritime-portuaire",
    source: "manuel",
  },
  // --- SECTORIEL 1 ---
  {
    keyword: "IA maintenance navire prédictive armateur",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "maritime-portuaire",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Maintenance prédictive des navires avec l'IA : moins d'arrêts imprévus",
      metaTitle: "IA maintenance navire prédictive armateur — Axion-IA.com",
      metaDescription:
        "L'IA analyse les données moteur, coque et équipements pour anticiper les pannes et limiter l'immobilisation des navires.",
      h2Variants: [
        "Quelles données navire l'IA analyse pour la maintenance prédictive ?",
        "ROI maintenance prédictive IA pour un armateur PME",
        "Intégration IA avec les systèmes de monitoring navire existants",
      ],
    },
    urlCible: "/fr/secteurs/maritime-portuaire",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
  },
  // --- SECTORIEL 2 ---
  {
    keyword: "automatisation documentation maritime IA",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "maritime-portuaire",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Automatiser la documentation maritime avec l'IA : connaissements, manifestes et rapports",
      metaTitle: "Automatisation documentation maritime IA — Axion-IA.com",
      metaDescription:
        "Pipeline IA pour la documentation maritime : connaissements, manifestes, certificats, rapports. Moins de saisie manuelle.",
      h2Variants: [
        "De la saisie manuelle à l'automatisation documentaire maritime",
        "Conformité OMI et documents maritimes : l'IA garde la norme",
        "Intégration IA documentation avec votre système de gestion navire",
      ],
    },
    urlCible: "/fr/secteurs/maritime-portuaire",
    canonicalParent: "/fr/secteurs/maritime-portuaire",
    source: "manuel",
  },
  // --- BENEFICE 1 ---
  {
    keyword: "réduire coûts exploitation navire IA",
    intent: "benefice",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "pme",
    secteur: "maritime-portuaire",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Réduire les coûts d'exploitation d'un navire grâce à l'IA : la méthode",
      metaTitle: "Réduire coûts exploitation navire IA — Axion-IA.com",
      metaDescription:
        "Carburant, maintenance, équipage, documentation : comment l'IA peut alléger les coûts d'exploitation des navires.",
      h2Variants: [
        "Les postes de coût navire les plus réductibles avec l'IA",
        "Optimisation de la consommation carburant avec l'IA",
        "Calculateur ROI IA pour armateurs PME",
      ],
    },
    urlCible: "/fr/secteurs/maritime-portuaire",
    canonicalParent: "/fr/secteurs/maritime-portuaire",
    source: "manuel",
  },
  // --- BENEFICE 2 ---
  {
    keyword: "optimiser consommation carburant navire IA",
    intent: "benefice",
    kbType: "industry_use_case",
    module: "implementation",
    cible: "pme",
    secteur: "maritime-portuaire",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Réduire la consommation de carburant des navires avec l'IA",
      metaTitle: "Optimiser carburant navire IA — Axion-IA.com France",
      metaDescription:
        "L'IA optimise la vitesse, l'assiette et la route des navires pour réduire la consommation de carburant et le CO₂.",
      h2Variants: [
        "Comment l'IA calcule la route optimale économie carburant",
        "Trim et vitesse optimaux : l'IA en temps réel vs le commandant",
        "ROI IA carburant navire : économies vs coût déploiement",
      ],
    },
    urlCible: "/fr/secteurs/maritime-portuaire",
    canonicalParent: "/fr/secteurs/maritime-portuaire",
    source: "manuel",
    note: "aligné CII et OMI MARPOL Annexe VI ; mots secondaires : IA décarbonation maritime",
  },
  // --- AEO 1 ---
  {
    keyword: "comment l'IA est-elle utilisée dans le transport maritime ?",
    intent: "aeo",
    kbType: "faq",
    module: "transversal",
    cible: "pme",
    secteur: "maritime-portuaire",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Comment l'IA est-elle utilisée dans le transport maritime ? 6 usages 2026",
      metaTitle: "IA dans le transport maritime : usages 2026 — Axion-IA.com",
      metaDescription:
        "Maintenance prédictive, optimisation de route, documentation, ports : 6 usages de l'IA dans le transport maritime.",
      h2Variants: [
        "1. Maintenance prédictive des navires avec l'IA",
        "3. Optimisation de route et réduction carburant",
        "6. Ports intelligents et IA : gestion des escales",
      ],
    },
    urlCible: "/fr/faq/ia-transport-maritime-usages",
    canonicalParent: "/fr/faq",
    source: "manuel",
    note: "AEO PAA fort ; schema.org FAQPage",
  },
  // --- AEO 2 ---
  {
    keyword: "l'IA peut-elle améliorer la sécurité maritime ?",
    intent: "aeo",
    kbType: "faq",
    module: "transversal",
    cible: "pme",
    secteur: "maritime-portuaire",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "L'IA peut-elle améliorer la sécurité maritime ? Ce que dit la pratique en 2026",
      metaTitle: "IA améliore sécurité maritime ? — Axion-IA.com",
      metaDescription:
        "Détection anomalies, alertes équipage, analyse météo, veille COLREG : comment l'IA renforce la sécurité maritime. Limites et bonnes pratiques.",
      h2Variants: [
        "Détection des comportements à risque à bord avec l'IA",
        "IA et analyse météo-océanographique pour la sécurité navigation",
        "Limites de l'IA en sécurité maritime : le commandant garde la main",
      ],
    },
    urlCible: "/fr/faq/ia-securite-maritime",
    canonicalParent: "/fr/faq",
    source: "manuel",
    note: "AEO PAA fort ; schema.org FAQPage",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// EXPORT AGRÉGÉ
// ─────────────────────────────────────────────────────────────────────────────

export const KW_SECTEURS_G7A: KeywordSeed[] = [
  ...KW_BANQUE_FINANCE,
  ...KW_ASSURANCE,
  ...KW_IMMOBILIER_PRO,
  ...KW_CYBERSECURITE,
  ...KW_COMMUNICATION_MEDIAS,
  ...KW_ENERGIE_CLEANTECH,
  ...KW_MARITIME_PORTUAIRE,
];
