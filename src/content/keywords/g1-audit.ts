/**
 * Keyword Strategy — Batch G1 : Audit × TPE / PME / ETI
 *
 * Mode G Phase 1 — généré 2026-05-20
 * Prompt master : `_AUDIT/PROMPT-KEYWORD-STRATEGY-MASTER-V1.md` v1.2
 *
 * Répartition :
 *   - TPE  : 25 seeds (D1 ×6, D2 ×7, D3 ×6, D4 ×6)
 *   - PME  : 25 seeds (D1 ×6, D2 ×7, D3 ×6, D4 ×6)
 *   - ETI  : 25 seeds (D1 ×6, D2 ×7, D3 ×6, D4 ×6)
 *   TOTAL  : 75 seeds
 *
 * Règles respectées :
 *   - niveau=1 jamais combiné à priorite=1
 *   - H1 ≠ keyword brut (toujours bénéfice + contexte)
 *   - metaTitle ≤ 60 chars / metaDescription ≤ 155 chars
 *   - urlCible conforme Section 7 du prompt master
 *   - "cabinet IA" ET "agence IA" couverts dans les transactionnels
 */

import type { KeywordSeed } from "./types";

// ─────────────────────────────────────────────
//  AUDIT × TPE
//  Douleur : Le dirigeant de TPE sait que l'IA existe mais ignore par où commencer
//  et craint de perdre du temps ou de l'argent sur quelque chose d'inadapté à son échelle.
//  Bénéfices chiffrés réalistes :
//    1. Identifier 2-3 tâches automatisables dès la 1re semaine (+5 h/semaine récupérées)
//    2. Réduire de 30 % le temps passé sur la facturation et les relances
//    3. Obtenir un plan d'action priorisé en 1 demi-journée (vs. mois de tâtonnements)
//    4. Éviter d'investir dans un outil inadapté (économiser 1 000-3 000 € d'abonnements inutiles)
//    5. Première automatisation déployée en < 4 semaines
//  Questions Google naturelles :
//    "audit IA pour artisan", "est-ce que l'IA peut aider une toute petite entreprise",
//    "comment savoir si l'IA est utile pour mon activité", "prix audit IA petite entreprise",
//    "par où commencer avec l'IA quand on est indépendant"
// ─────────────────────────────────────────────

export const KW_AUDIT_G1: KeywordSeed[] = [
  // ── TPE — D1 TRANSACTIONNEL ──────────────────────────────────────────────

  {
    keyword: "audit IA pour TPE",
    intent: "transactionnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Audit IA pour TPE — Identifiez vos 3 premiers gains concrets en une demi-journée",
      metaTitle: "Audit IA pour TPE | Axion-IA.com — sur site",
      metaDescription:
        "Spécialiste IA des TPE. Un audit court pour repérer vos premières automatisations, avec un plan d'action écrit. Devis gratuit.",
      h2Variants: [
        "Pourquoi un audit IA est essentiel même pour une TPE ?",
        "Comment se déroule l'audit IA Axion-IA.com pour les TPE ?",
        "Quels résultats concrets après l'audit ?",
      ],
    },
    urlCible: "/fr/audit/tpe-1-jour",
    canonicalParent: "/fr/audit/",
    source: "manuel",
    note: "Page pilier TPE — schema.org Service + FAQPage",
  },

  {
    keyword: "cabinet IA audit petite entreprise",
    intent: "transactionnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Un spécialiste IA dédié aux petites entreprises — audit clair, sans jargon",
      metaTitle: "Spécialiste IA petite entreprise | Audit Axion-IA.com",
      metaDescription:
        "Axion-IA.com : l'IA à taille humaine pour TPE, artisans et indépendants. Audit court et plan d'action. Devis gratuit.",
      h2Variants: [
        "Ce qu'un spécialiste IA apporte de concret à une TPE",
        "Comment choisir le bon spécialiste IA quand on est une petite structure ?",
      ],
    },
    urlCible: "/fr/audit/tpe-1-jour",
    canonicalParent: "/fr/audit/",
    source: "manuel",
    note: "Mot-clé secondaire de la page /fr/audit/tpe-1-jour — ne pas créer une URL séparée",
  },

  {
    keyword: "agence IA diagnostic TPE artisan",
    intent: "transactionnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Audit IA pour artisans et TPE — comprenez vos gains possibles avant d'investir",
      metaTitle: "Agence IA diagnostic TPE artisan | Axion-IA.com",
      metaDescription:
        "Agence IA opérationnelle. Audit adapté aux artisans et TPE : pas de jargon, du concret sur vos tâches du quotidien. Devis gratuit.",
      h2Variants: [
        "Ce qu'une agence IA peut faire pour un artisan",
        "Audit IA : à quoi cela ressemble pour une TPE ?",
      ],
    },
    urlCible: "/fr/audit/tpe-1-jour",
    canonicalParent: "/fr/audit/",
    source: "manuel",
    note: "Couvre l'intention 'agence IA' — variante sémantique de 'cabinet IA'",
  },

  {
    keyword: "devis audit IA indépendant",
    intent: "transactionnel",
    kbType: "faq",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Devis audit IA pour indépendants — transparent, sans engagement",
      metaTitle: "Devis audit IA indépendant | Axion-IA.com",
      metaDescription:
        "Demandez votre devis audit IA. Prestation adaptée aux indépendants et micro-entrepreneurs, sans engagement et personnalisée.",
      h2Variants: [
        "Combien coûte un audit IA pour un indépendant ?",
        "Comment obtenir un devis audit IA rapide ?",
      ],
    },
    urlCible: "/fr/audit/tpe-1-jour",
    canonicalParent: "/fr/audit/",
    source: "manuel",
    note: "Intent commercial fort — CTA devis gratuit en priorité",
  },

  {
    keyword: "prestataire audit IA micro-entreprise",
    intent: "transactionnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Prestataire IA pour micro-entreprises — un audit qui colle à votre réalité terrain",
      metaTitle: "Prestataire audit IA micro-entreprise | Axion-IA.com",
      metaDescription:
        "Axion-IA.com accompagne les micro-entreprises. Audit IA clé en main : analyse de vos process, priorisation, plan d'action. Sans surcharge.",
      h2Variants: [
        "Pourquoi un prestataire IA spécialisé TPE change tout",
        "Ce que comprend l'audit IA pour une micro-entreprise",
      ],
    },
    urlCible: "/fr/audit/tpe-1-jour",
    canonicalParent: "/fr/audit/",
    source: "manuel",
  },

  {
    keyword: "audit intelligence artificielle TPE France",
    intent: "transactionnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "tpe",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "Audit Intelligence Artificielle TPE — le diagnostic qui transforme votre quotidien",
      metaTitle: "Audit intelligence artificielle TPE | Axion-IA.com France",
      metaDescription:
        "Audit IA sur mesure pour TPE françaises. Repérez vos pistes de gains et priorisez vos actions. Équipe basée en France.",
      h2Variants: [
        "Qu'est-ce qu'un audit d'intelligence artificielle pour une TPE ?",
        "À quoi sert l'audit IA en pratique pour une petite entreprise ?",
      ],
    },
    urlCible: "/fr/audit/tpe-1-jour",
    canonicalParent: "/fr/audit/",
    source: "manuel",
    note: "Niveau 2 — priorité 2 (besoin autorité domaine avant d'attaquer)",
  },

  // ── TPE — D2 BÉNÉFICE / ROI ──────────────────────────────────────────────

  {
    keyword: "gagner du temps avec l'IA quand on est artisan",
    intent: "benefice",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Artisans : récupérez du temps chaque semaine grâce à l'IA — sans changer de métier",
      metaTitle: "Gagner du temps avec l'IA pour artisans | Axion-IA.com",
      metaDescription:
        "Un artisan peut gagner du temps en automatisant devis, relances et planning. Découvrez comment avec l'audit IA Axion-IA.com.",
      h2Variants: [
        "Les 3 tâches d'un artisan que l'IA peut automatiser immédiatement",
        "Combien d'heures un artisan peut-il vraiment économiser avec l'IA ?",
        "Artisans : reprendre la main sur son temps",
      ],
    },
    urlCible: "/fr/blog/gagner-temps-ia-artisan",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
    note: "Article blog généré par Content Engine — lien interne vers /fr/audit/tpe-1-jour",
  },

  {
    keyword: "réduire les tâches administratives d'une TPE avec l'IA",
    intent: "benefice",
    kbType: "automation_recipe",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "TPE : allégez vos tâches admin avec l'IA",
      metaTitle: "Réduire tâches admin TPE avec l'IA | Axion-IA.com",
      metaDescription:
        "Facturation, relances, devis : l'IA peut prendre en charge une partie de vos tâches admin. Un audit pour identifier quoi automatiser en premier.",
      h2Variants: [
        "Quelles tâches admin une TPE peut-elle déléguer à l'IA ?",
        "L'automatisation administrative pour TPE : par où commencer ?",
        "Résultats concrets : avant/après automatisation IA en TPE",
      ],
    },
    urlCible: "/fr/guides/automatiser-admin-tpe-ia",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
  },

  {
    keyword: "ROI audit IA petite entreprise",
    intent: "benefice",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "ROI d'un audit IA pour une petite entreprise — chiffres réels, pas de promesses vagues",
      metaTitle: "ROI audit IA petite entreprise | Axion-IA.com",
      metaDescription:
        "Un audit IA, sur devis après un échange, identifie les tâches où gagner du temps. Estimez vos gains avec notre simulateur.",
      h2Variants: [
        "Comment calculer le ROI d'un audit IA pour une petite entreprise ?",
        "Quels gains concrets attendre d'un audit IA TPE ?",
        "L'audit IA se rentabilise-t-il vraiment pour une TPE ?",
      ],
    },
    urlCible: "/fr/ressources/roi-ia-tpe",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
    note: "Calculateur ROI — schema.org Article + HowTo",
  },

  {
    keyword: "économiser sur les coûts administratifs TPE grâce à l'IA",
    intent: "benefice",
    kbType: "automation_recipe",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Réduisez vos coûts d'administration — l'IA prend en charge le travail répétitif",
      metaTitle: "Économiser coûts admin TPE IA | Axion-IA.com",
      metaDescription:
        "Axion-IA.com identifie les postes de coûts administratifs les plus automatisables de votre TPE, puis met en place la première automatisation.",
      h2Variants: [
        "Où les TPE perdent-elles le plus d'argent en tâches inutiles ?",
        "3 automatisations IA qui font baisser les coûts admin dès le 1er mois",
      ],
    },
    urlCible: "/fr/blog/reduire-couts-admin-tpe-ia",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
  },

  {
    keyword: "automatiser la facturation d'une TPE avec l'IA",
    intent: "benefice",
    kbType: "automation_recipe",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Automatisez votre facturation — libérez du temps chaque semaine",
      metaTitle: "Automatiser facturation TPE IA | Axion-IA.com",
      metaDescription:
        "Facturation automatisée, relances intelligentes : visez du temps gagné. L'audit Axion-IA.com prépare votre première automatisation.",
      h2Variants: [
        "Comment automatiser sa facturation quand on est une TPE ?",
        "Quels outils IA pour automatiser la facturation d'une petite entreprise ?",
      ],
    },
    urlCible: "/fr/guides/automatiser-facturation-tpe-ia",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
  },

  {
    keyword: "IA pour indépendant premier pas concret",
    intent: "benefice",
    kbType: "guide",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Premier pas avec l'IA pour les indépendants — concret, rapide, sans risque",
      metaTitle: "IA pour indépendant premier pas concret | Axion-IA.com",
      metaDescription:
        "Guide pas à pas pour les indépendants qui veulent démarrer avec l'IA sans se perdre. 3 actions à faire cette semaine pour gagner du temps.",
      h2Variants: [
        "Par où commencer avec l'IA quand on est indépendant ?",
        "Les 3 premières automatisations à tester quand on est solo",
        "Comment éviter de perdre du temps à tester des outils IA inutiles ?",
      ],
    },
    urlCible: "/fr/guides/ia-independant-premiers-pas",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
  },

  {
    keyword: "TPE automatiser relances clients impayés IA",
    intent: "benefice",
    kbType: "automation_recipe",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Zéro impayé oublié — automatisez vos relances clients en TPE avec l'IA",
      metaTitle: "Automatiser relances clients impayés TPE IA | Axion-IA.com",
      metaDescription:
        "Relances automatisées pour moins d'oublis et des encaissements suivis. L'audit Axion-IA.com identifie le process de relance adapté.",
      h2Variants: [
        "Comment automatiser les relances d'impayés sans paraître agressif ?",
        "Quels outils IA pour gérer les relances clients d'une TPE ?",
      ],
    },
    urlCible: "/fr/guides/automatiser-relances-clients-tpe-ia",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
  },

  // ── TPE — D3 INFORMATIONNEL ──────────────────────────────────────────────

  {
    keyword: "comment savoir si l'IA est utile pour ma TPE",
    intent: "informationnel",
    kbType: "guide",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "L'IA est-elle vraiment utile pour votre TPE ? — Les 5 signaux qui ne trompent pas",
      metaTitle: "L'IA utile pour une TPE ? | Guide Axion-IA.com 2026",
      metaDescription:
        "5 questions pour savoir si l'IA peut vraiment vous faire gagner du temps. Guide honnête, sans promesses excessives, par des experts IA terrain.",
      h2Variants: [
        "Les 5 indicateurs qui montrent qu'une TPE peut bénéficier de l'IA",
        "À quel moment l'IA devient rentable pour une petite structure ?",
        "Ce que l'IA ne peut pas faire pour une TPE (soyons honnêtes)",
      ],
    },
    urlCible: "/fr/guides/ia-utile-tpe-comment-savoir",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
    note: "Top du funnel informationnel — lien CTA vers /fr/audit/tpe-1-jour",
  },

  {
    keyword: "guide IA pour petite entreprise débutant 2026",
    intent: "informationnel",
    kbType: "guide",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Guide IA pour petite entreprise 2026 — De zéro à votre première automatisation",
      metaTitle: "Guide IA petite entreprise débutant 2026 | Axion-IA.com",
      metaDescription:
        "Le guide complet IA pour TPE : comprendre, choisir, démarrer. Pas de jargon, des cas concrets français, un plan d'action en 3 étapes.",
      h2Variants: [
        "Qu'est-ce que l'IA peut concrètement faire pour une petite entreprise ?",
        "Par où commencer quand on n'y connaît rien à l'IA ?",
        "Les erreurs à éviter pour une TPE qui se lance dans l'IA",
      ],
    },
    urlCible: "/fr/guides/ia-petite-entreprise-debutant-2026",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
  },

  {
    keyword: "intelligence artificielle artisan boulanger coiffeur",
    intent: "informationnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "L'IA pour les artisans — ce qui fonctionne vraiment pour un boulanger, un coiffeur, un plombier",
      metaTitle: "IA pour artisans — cas concrets | Axion-IA.com 2026",
      metaDescription:
        "Cas d'usage IA concrets pour artisans : prise de RDV, stock, devis automatisés. Quels outils et quel budget.",
      h2Variants: [
        "Quelles tâches un artisan peut-il vraiment automatiser avec l'IA ?",
        "IA pour boulanger : gestion des commandes et planning automatisés",
        "IA pour coiffeur et prestataires de service : réservation et relances clients",
      ],
    },
    urlCible: "/fr/blog/ia-pour-artisans-cas-concrets",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
  },

  {
    keyword: "IA pour auto-entrepreneur sans compétences techniques",
    intent: "informationnel",
    kbType: "guide",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Utilisez l'IA sans être développeur — guide pour auto-entrepreneurs",
      metaTitle: "IA auto-entrepreneur sans compétences tech | Axion-IA.com",
      metaDescription:
        "Pas besoin d'être développeur pour profiter de l'IA. Guide pratique pour auto-entrepreneurs : 3 outils simples, 0 code, résultats dès la 1re semaine.",
      h2Variants: [
        "Quels outils IA fonctionnent sans compétences techniques pour un auto-entrepreneur ?",
        "Comment intégrer l'IA dans son activité quand on n'est pas technique ?",
        "Les 3 outils IA no-code les plus utiles pour un auto-entrepreneur",
      ],
    },
    urlCible: "/fr/guides/ia-auto-entrepreneur-sans-technique",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
  },

  {
    keyword: "qu'est-ce qu'un audit IA pour une petite entreprise",
    intent: "informationnel",
    kbType: "faq",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Qu'est-ce qu'un audit IA pour une petite entreprise ? — Explication complète",
      metaTitle: "Audit IA petite entreprise : définition | Axion-IA.com",
      metaDescription:
        "Un audit IA pour TPE, c'est quoi ? Durée, livrable, prix, résultats attendus. Tout ce qu'il faut savoir avant de commander un audit.",
      h2Variants: [
        "Définition : qu'est-ce qu'un audit IA en entreprise ?",
        "Que contient le livrable d'un audit IA pour une TPE ?",
        "En combien de temps se déroule un audit IA pour une petite structure ?",
      ],
    },
    urlCible: "/fr/faq/qu-est-ce-qu-un-audit-ia-petite-entreprise",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
    note: "FAQPage schema.org — vise les featured snippets",
  },

  {
    keyword: "comment démarrer l'IA dans une TPE guide complet",
    intent: "informationnel",
    kbType: "guide",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Démarrer l'IA dans votre TPE — le guide complet 2026 en 5 étapes",
      metaTitle: "Démarrer l'IA en TPE — Guide complet 2026 | Axion-IA.com",
      metaDescription:
        "5 étapes pour démarrer l'IA dans votre TPE : audit, choix d'outils, première automatisation, formation, suivi. Guide opérationnel gratuit.",
      h2Variants: [
        "Étape 1 : évaluer les besoins IA de sa TPE",
        "Étape 2 : choisir les bons outils IA pour une petite structure",
        "Étape 3 : lancer sa première automatisation sans risque",
      ],
    },
    urlCible: "/fr/guides/demarrer-ia-tpe-guide-complet",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
  },

  // ── TPE — D4 AEO / QUESTIONS ─────────────────────────────────────────────

  {
    keyword: "faut-il un audit IA avant d'acheter un outil pour sa TPE ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Faut-il un audit IA avant d'acheter un outil ? — La réponse honnête",
      metaTitle: "Audit IA avant achat outil TPE ? | Axion-IA.com FAQ",
      metaDescription:
        "Sans analyse préalable, une TPE peut acheter un outil IA inadapté. L'audit Axion-IA.com identifie les bons outils en amont.",
      h2Variants: [
        "Pourquoi acheter un outil IA sans audit est risqué pour une TPE ?",
        "Que révèle un audit IA sur les vrais besoins d'une petite entreprise ?",
      ],
    },
    urlCible: "/fr/faq/faut-il-audit-ia-avant-acheter-outil-tpe",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
    note: "PAA direct — FAQPage schema.org",
  },

  {
    keyword: "combien coûte un audit IA pour une petite entreprise ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Combien coûte un audit IA pour une petite entreprise ? — Devis sans surprise",
      metaTitle: "Prix audit IA petite entreprise | Axion-IA.com FAQ",
      metaDescription:
        "Audit IA Axion-IA.com pour TPE : format court, plan d'action priorisé. Devis écrit et gratuit, après un échange.",
      h2Variants: [
        "Quel est le tarif d'un audit IA pour une TPE ?",
        "L'audit IA est-il rentable pour une petite structure ?",
      ],
    },
    urlCible: "/fr/faq/combien-coute-audit-ia-petite-entreprise",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
  },

  {
    keyword: "est-ce que l'IA peut vraiment aider une très petite entreprise ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "L'IA peut-elle vraiment aider une TPE ? — Oui, et voici la preuve",
      metaTitle: "L'IA vraiment utile pour TPE ? | Axion-IA.com FAQ 2026",
      metaDescription:
        "Oui, l'IA aide les TPE : un artisan prépare ses devis plus vite, un commerçant suit ses impayés, une micro-entreprise automatise sa facturation.",
      h2Variants: [
        "Exemples concrets d'IA qui aide des TPE aujourd'hui",
        "Ce que l'IA peut et ne peut pas faire pour une TPE en 2026",
      ],
    },
    urlCible: "/fr/faq/ia-vraiment-utile-tpe",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
  },

  {
    keyword: "quelle différence entre audit IA et formation IA pour une TPE ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Audit IA ou formation IA pour votre TPE ? — Lequel choisir en premier",
      metaTitle: "Audit IA vs formation IA TPE | Axion-IA.com FAQ",
      metaDescription:
        "Audit IA = diagnostic de vos besoins. Formation IA = monter en compétences. Pour une TPE, l'audit passe d'abord : il définit quoi apprendre.",
      h2Variants: [
        "Quand faut-il faire un audit IA avant une formation ?",
        "Audit IA et formation IA : deux étapes complémentaires pour une TPE",
      ],
    },
    urlCible: "/fr/faq/audit-ia-vs-formation-ia-tpe",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
    note: "Lien interne vers /fr/audit/tpe-1-jour ET /fr/interventions-formations/tpe",
  },

  {
    keyword: "en combien de temps un audit IA TPE est livré ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "tpe",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "En combien de temps est livré un audit IA pour une TPE ?",
      metaTitle: "Délai audit IA TPE | Axion-IA.com FAQ",
      metaDescription:
        "L'audit IA Axion-IA.com pour TPE est court. Vous recevez un plan d'action écrit et priorisé, puis vous décidez de la mise en œuvre.",
      h2Variants: [
        "Déroulement d'une journée d'audit IA pour une TPE",
        "Que reçoit-on à la fin d'un audit IA chez Axion-IA.com ?",
      ],
    },
    urlCible: "/fr/faq/delai-livraison-audit-ia-tpe",
    canonicalParent: "/fr/audit/tpe-1-jour",
    source: "manuel",
  },

  // ─────────────────────────────────────────────
  //  AUDIT × PME
  //  Douleur : La PME veut structurer son approche IA mais manque de méthode
  //  interne — elle a testé des outils en ordre dispersé, sans résultats mesurables.
  //  Bénéfices chiffrés réalistes :
  //    1. Cartographier 8-12 process automatisables (gain potentiel > 40 k€/an)
  //    2. Prioriser les 3 chantiers avec le meilleur ROI à 6 mois
  //    3. Livrable de gouvernance IA pour rassurer le CODIR
  //    4. Réduire les coûts opérationnels de 20-25 % sur les process ciblés
  //    5. Premier POC en production en 6 semaines
  //  Questions Google naturelles :
  //    "audit IA PME prix", "comment faire un diagnostic IA pour une PME",
  //    "cabinet IA PME recommandé France", "ROI audit IA PME",
  //    "agence IA PME accompagnement transformation"
  // ─────────────────────────────────────────────

  // ── PME — D1 TRANSACTIONNEL ──────────────────────────────────────────────

  {
    keyword: "audit IA PME",
    intent: "transactionnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "pme",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "Audit IA PME — cartographiez vos 10 process automatisables, priorisez les 3 plus rentables",
      metaTitle: "Audit IA PME | Axion-IA.com — Diagnostic stratégique",
      metaDescription:
        "Axion-IA.com audite votre PME et identifie les process à automatiser en priorité. Livrable CODIR, plan d'action 90 jours. Devis gratuit.",
      h2Variants: [
        "Qu'est-ce qu'un audit IA Ciblé pour une PME ?",
        "Comment se déroule l'audit IA Axion-IA.com pour une PME ?",
        "Quels résultats concrets après un audit IA PME ?",
        "Combien coûte un audit IA pour une PME ?",
      ],
    },
    urlCible: "/fr/audit/pme",
    canonicalParent: "/fr/audit/",
    source: "manuel",
    note: "Page pilier PME — HEAD niveau 2, priorité 2 (attaquer dès l'autorité acquise)",
  },

  {
    keyword: "cabinet IA PME France audit transformation",
    intent: "transactionnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Spécialiste IA PME — accompagnement audit jusqu'à la transformation opérationnelle",
      metaTitle: "Spécialiste IA PME France | Audit Axion-IA.com",
      metaDescription:
        "Spécialiste IA des PME. Audit stratégique, plan de transformation, premier POC. Depuis Paris, interventions toute la France. Devis gratuit.",
      h2Variants: [
        "Pourquoi choisir un spécialiste IA des PME ?",
        "Audit + transformation IA : un accompagnement bout en bout pour les PME",
      ],
    },
    urlCible: "/fr/audit/pme",
    canonicalParent: "/fr/audit/",
    source: "manuel",
  },

  {
    keyword: "agence IA PME diagnostic priorisation",
    intent: "transactionnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Agence IA PME — diagnostic et priorisation pour une transformation qui tient la route",
      metaTitle: "Agence IA PME diagnostic priorisation | Axion-IA.com",
      metaDescription:
        "Axion-IA.com, agence IA opérationnelle pour PME. Analyse de vos process, priorités par retour attendu, feuille de route. Devis après un échange.",
      h2Variants: [
        "Qu'est-ce qu'une agence IA fait concrètement pour une PME ?",
        "Comment une agence IA priorise les chantiers d'une PME ?",
      ],
    },
    urlCible: "/fr/audit/pme",
    canonicalParent: "/fr/audit/",
    source: "manuel",
  },

  {
    keyword: "devis audit IA PME 10 salariés",
    intent: "transactionnel",
    kbType: "faq",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Demandez votre devis audit IA PME — personnalisé selon votre taille et secteur",
      metaTitle: "Devis audit IA PME | Axion-IA.com",
      metaDescription:
        "Audit IA PME sur mesure selon votre effectif et votre secteur. Devis écrit et gratuit après un échange, sans engagement.",
      h2Variants: [
        "Comment est calculé le tarif d'un audit IA pour une PME ?",
        "Quel budget prévoir pour un audit IA selon la taille de la PME ?",
      ],
    },
    urlCible: "/fr/audit/pme",
    canonicalParent: "/fr/audit/",
    source: "manuel",
  },

  {
    keyword: "prestataire audit IA PME industrie BTP",
    intent: "transactionnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "pme",
    secteur: "construction-btp",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Audit IA pour PME en industrie et BTP — les cas d'usage qui font vraiment la différence",
      metaTitle: "Audit IA PME industrie BTP | Axion-IA.com",
      metaDescription:
        "Axion-IA.com audite les PME industrielles et du BTP : planification de chantier, stocks, conformité. Plan d'action par secteur.",
      h2Variants: [
        "Cas d'usage IA concrets pour une PME dans le BTP",
        "Comment l'audit IA s'adapte aux contraintes d'une PME industrielle ?",
      ],
    },
    urlCible: "/fr/audit/construction-btp",
    canonicalParent: "/fr/audit/",
    source: "manuel",
    note: "Croise module audit × secteur BTP — URL /fr/audit/construction-btp",
  },

  {
    keyword: "cabinet IA Paris PME audit stratégique",
    intent: "transactionnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Spécialiste IA à Paris — audit stratégique pour PME sur toute la France",
      metaTitle: "Spécialiste IA Paris PME audit | Axion-IA.com",
      metaDescription:
        "Spécialiste IA intervenant à Paris et en Île-de-France. Audit stratégique pour PME, sur site ou à distance. Devis gratuit.",
      h2Variants: [
        "Pourquoi choisir un spécialiste IA parisien pour auditer une PME en région ?",
        "Audit IA à distance ou sur site pour une PME : quelle formule choisir ?",
      ],
    },
    urlCible: "/fr/audit/pme",
    canonicalParent: "/fr/audit/",
    source: "manuel",
    note: "Variante locale Paris — pSEO complémentaire géré séparément",
  },

  // ── PME — D2 BÉNÉFICE / ROI ──────────────────────────────────────────────

  {
    keyword: "réduire les coûts opérationnels d'une PME avec l'IA",
    intent: "benefice",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Réduisez vos coûts opérationnels avec l'IA — sans tout refaire",
      metaTitle: "Réduire coûts opérationnels PME IA | Axion-IA.com",
      metaDescription:
        "PME : réduisez vos coûts opérationnels en automatisant les tâches à faible valeur ajoutée. L'audit IA identifie les leviers.",
      h2Variants: [
        "Quels coûts opérationnels une PME peut-elle réduire avec l'IA ?",
        "Calcul du potentiel d'économies IA pour une PME moyenne",
        "Exemples de réduction de coûts IA dans des PME françaises",
      ],
    },
    urlCible: "/fr/ressources/roi-ia-pme",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
  },

  {
    keyword: "automatiser les process RH d'une PME grâce à l'IA",
    intent: "benefice",
    kbType: "automation_recipe",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Automatisez vos process RH — gagnez du temps sans changer votre SIRH",
      metaTitle: "Automatiser process RH PME IA | Axion-IA.com",
      metaDescription:
        "Tri de CV, onboarding, plannings : l'IA peut automatiser une partie des tâches RH d'une PME. L'audit Axion-IA.com identifie lesquelles.",
      h2Variants: [
        "Quelles tâches RH une PME peut-elle automatiser avec l'IA ?",
        "IA RH pour PME : tri CV, onboarding et plannings automatisés",
      ],
    },
    urlCible: "/fr/guides/automatiser-rh-pme-ia",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
  },

  {
    keyword: "PME augmenter chiffre d'affaires avec l'IA sans recruter",
    intent: "benefice",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Augmentez votre CA sans recruter — comment l'IA libère la capacité de vente de votre PME",
      metaTitle: "PME : augmenter CA avec l'IA sans recruter | Axion-IA.com",
      metaDescription:
        "L'IA libère du temps commercial dans les PME : prospection, relances, qualification des contacts, pour viser plus de chiffre d'affaires.",
      h2Variants: [
        "Comment l'IA permet à une PME de vendre plus sans recruter ?",
        "Prospection et relances automatisées : le levier IA le plus rentable pour une PME",
      ],
    },
    urlCible: "/fr/blog/augmenter-ca-pme-ia-sans-recruter",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
  },

  {
    keyword: "PME économiser sur la comptabilité avec l'IA",
    intent: "benefice",
    kbType: "automation_recipe",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Allégez vos tâches comptables — l'IA prend en charge le répétitif",
      metaTitle: "Économiser comptabilité PME avec l'IA | Axion-IA.com",
      metaDescription:
        "Rapprochements bancaires, notes de frais, relances fournisseurs : l'IA automatise une partie des tâches comptables d'une PME.",
      h2Variants: [
        "Quelles tâches comptables une PME peut-elle automatiser avec l'IA ?",
        "IA et comptabilité PME : économies réelles et limites",
      ],
    },
    urlCible: "/fr/blog/economiser-comptabilite-pme-ia",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
  },

  {
    keyword: "ROI IA PME calcul gains potentiels",
    intent: "benefice",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Calculez le ROI de l'IA dans votre PME — méthodologie et chiffres réels",
      metaTitle: "ROI IA PME calcul gains | Axion-IA.com",
      metaDescription:
        "Comment calculer le retour d'un projet IA en PME ? Méthode, simulateur et hypothèses à vérifier sur vos propres chiffres.",
      h2Variants: [
        "Comment calculer le ROI d'un projet IA pour une PME ?",
        "Quels gains financiers réels une PME peut-elle espérer de l'IA ?",
        "ROI de l'IA en PME française : comment le calculer",
      ],
    },
    urlCible: "/fr/ressources/roi-ia-pme",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
  },

  {
    keyword: "PME gagner 10 heures par semaine avec l'IA",
    intent: "benefice",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Du temps rendu à votre équipe — le potentiel de l'IA en PME",
      metaTitle: "PME : gagner du temps avec l'IA | Axion-IA.com",
      metaDescription:
        "Une PME peut libérer du temps d'équipe en automatisant ses process répétitifs. L'audit Axion-IA.com identifie lesquels.",
      h2Variants: [
        "Comment libérer 10 heures hebdomadaires dans une PME grâce à l'IA ?",
        "Les 3 process les plus chronophages dans une PME et comment les automatiser",
      ],
    },
    urlCible: "/fr/blog/pme-gagner-10h-semaine-ia",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
  },

  {
    keyword: "transformation numérique PME par l'IA résultats concrets",
    intent: "benefice",
    kbType: "case_study",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Transformation numérique PME par l'IA — résultats concrets, pas des promesses",
      metaTitle: "Transformation numérique PME IA résultats | Axion-IA.com",
      metaDescription:
        "PME françaises : comment l'IA peut transformer vos opérations. Gains visés, étapes et process à automatiser en premier.",
      h2Variants: [
        "Comment une PME française peut se transformer avec l'IA",
        "Combien de temps dure une transformation IA dans une PME ?",
      ],
    },
    urlCible: "/fr/cas-clients/transformation-ia-pme",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
  },

  // ── PME — D3 INFORMATIONNEL ──────────────────────────────────────────────

  {
    keyword: "comment faire un diagnostic IA pour une PME",
    intent: "informationnel",
    kbType: "guide",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Comment faire un audit IA dans sa PME — méthode en 5 étapes",
      metaTitle: "Audit IA en PME : comment faire ? | Axion-IA.com 2026",
      metaDescription:
        "Méthode complète pour diagnostiquer le potentiel IA de votre PME : cartographie process, priorisation, estimation ROI. Guide opérationnel gratuit.",
      h2Variants: [
        "Étape 1 : cartographier les process de sa PME",
        "Étape 2 : évaluer l'automatisabilité de chaque process",
        "Étape 3 : prioriser par ROI et faisabilité technique",
      ],
    },
    urlCible: "/fr/guides/diagnostic-ia-pme-methode",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
  },

  {
    keyword: "guide IA PME 2026 complet démarrage",
    intent: "informationnel",
    kbType: "guide",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Guide IA PME 2026 — Tout ce qu'il faut savoir pour bien démarrer",
      metaTitle: "Guide IA PME 2026 complet | Axion-IA.com",
      metaDescription:
        "Le guide IA PME 2026 : audit, outils, implémentation, coûts, résultats. Par Axion-IA.com, start-up française de l'IA en entreprise.",
      h2Variants: [
        "Pourquoi les PME françaises se lancent dans l'IA en 2026 ?",
        "Les 6 étapes d'une transformation IA réussie en PME",
        "Budget et financement : combien coûte l'IA pour une PME en 2026 ?",
      ],
    },
    urlCible: "/fr/guides/ia-pme-guide-complet-2026",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
  },

  {
    keyword: "intelligence artificielle PME juridique droit",
    intent: "informationnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "IA pour les PME du secteur juridique — cas d'usage concrets et limites légales",
      metaTitle: "IA PME secteur juridique | Axion-IA.com 2026",
      metaDescription:
        "Spécialiste IA du secteur juridique : audit des process, automatisation contrats, conformité RGPD. Axion-IA.com accompagne les PME du droit.",
      h2Variants: [
        "Quels process juridiques une PME peut-elle automatiser avec l'IA ?",
        "IA et droit : ce que les PME du secteur juridique peuvent déléguer à l'IA",
      ],
    },
    urlCible: "/fr/audit/conseil-affaires",
    canonicalParent: "/fr/audit/",
    source: "manuel",
  },

  {
    keyword: "pourquoi les PME françaises n'adoptent pas l'IA",
    intent: "informationnel",
    kbType: "guide",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Pourquoi les PME françaises tardent à adopter l'IA — et comment lever les freins",
      metaTitle: "Freins adoption IA dans les PME françaises | Axion-IA.com",
      metaDescription:
        "Manque de méthode, retour flou, résistance interne : les freins à l'IA dans les PME françaises et comment Axion-IA.com aide à les lever.",
      h2Variants: [
        "Les 5 freins à l'adoption de l'IA dans les PME françaises",
        "Comment lever les résistances internes à l'IA dans une PME ?",
        "PME et IA : pourquoi certaines échouent là où d'autres réussissent",
      ],
    },
    urlCible: "/fr/blog/freins-adoption-ia-pme-france",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
  },

  {
    keyword: "cas d'usage IA PME industrie concrets 2026",
    intent: "informationnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "pme",
    secteur: "industrie-manufacturiere",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "10 cas d'usage IA concrets pour les PME industrielles en 2026",
      metaTitle: "Cas d'usage IA PME industrie 2026 | Axion-IA.com",
      metaDescription:
        "Maintenance prédictive, contrôle qualité, planning machine : 10 cas d'usage IA concrets testés dans des PME industrielles françaises.",
      h2Variants: [
        "Maintenance prédictive IA en PME industrielle",
        "Contrôle qualité automatisé par IA dans une PME",
        "Planning de production optimisé par IA",
      ],
    },
    urlCible: "/fr/blog/cas-usage-ia-pme-industrie-2026",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
  },

  {
    keyword: "intelligence artificielle PME informatique IT",
    intent: "informationnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "pme",
    secteur: "it-numerique",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "IA pour les PME de l'IT — comment transformer votre activité de services numériques",
      metaTitle: "IA pour PME IT informatique | Axion-IA.com 2026",
      metaDescription:
        "PME IT : automatisation support, génération de code, monitoring IA. L'audit Axion-IA.com identifie vos 3 premiers chantiers IA. Devis gratuit.",
      h2Variants: [
        "Quels services IT une PME peut-elle automatiser avec l'IA ?",
        "IA pour PME informatique : support client, devops, veille technologique",
      ],
    },
    urlCible: "/fr/audit/it-numerique",
    canonicalParent: "/fr/audit/",
    source: "manuel",
  },

  // ── PME — D4 AEO / QUESTIONS ─────────────────────────────────────────────

  {
    keyword: "quel est le ROI d'un audit IA pour une PME ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Quel est le ROI d'un audit IA pour une PME ? — Chiffres réels",
      metaTitle: "ROI audit IA PME : combien ça rapporte ? | Axion-IA.com",
      metaDescription:
        "Un audit IA PME est chiffré sur devis, après un échange. Il classe vos process selon les gains attendus.",
      h2Variants: [
        "Comment calculer le ROI d'un audit IA pour une PME ?",
        "Exemples de ROI d'audit IA dans des PME françaises",
      ],
    },
    urlCible: "/fr/faq/roi-audit-ia-pme",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
    note: "Question PAA haute fréquence",
  },

  {
    keyword: "combien d'employés faut-il pour justifier un audit IA PME ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Combien de salariés faut-il pour qu'un audit IA soit rentable en PME ?",
      metaTitle: "Taille PME pour audit IA : à partir de combien ?",
      metaDescription:
        "L'audit IA devient rentable à partir de 5-10 salariés. En dessous, l'audit court TPE convient mieux. Axion-IA.com vous oriente gratuitement.",
      h2Variants: [
        "À partir de combien de salariés un audit IA est rentable ?",
        "TPE ou PME : quel audit IA choisir selon la taille ?",
      ],
    },
    urlCible: "/fr/faq/taille-pme-audit-ia-rentable",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
  },

  {
    keyword: "faut-il un DSI pour lancer l'IA dans une PME ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Faut-il un DSI pour lancer l'IA dans une PME ? — Non, voici pourquoi",
      metaTitle: "DSI obligatoire pour IA PME ? | Axion-IA.com FAQ",
      metaDescription:
        "Non, une PME sans DSI peut déployer l'IA. L'audit Axion-IA.com identifie les outils no-code adaptés et forme l'équipe existante. Sans recrutement.",
      h2Variants: [
        "Peut-on déployer l'IA sans ressources techniques internes dans une PME ?",
        "Les outils IA accessibles aux PME sans compétences IT internes",
      ],
    },
    urlCible: "/fr/faq/dsi-obligatoire-pour-ia-pme",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
  },

  {
    keyword: "quelle différence entre cabinet IA et agence digitale pour une PME ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Spécialiste IA vs agence digitale pour une PME — quelle différence, lequel choisir ?",
      metaTitle: "Spécialiste IA vs agence digitale PME | Axion-IA.com FAQ",
      metaDescription:
        "Un spécialiste IA se concentre sur l'automatisation et la transformation opérationnelle. Une agence digitale, sur le marketing. Guide comparatif.",
      h2Variants: [
        "En quoi un spécialiste IA diffère-t-il d'une agence digitale ?",
        "Pour une PME : spécialiste IA, SSII, freelance ou agence digitale ?",
      ],
    },
    urlCible: "/fr/faq/cabinet-ia-vs-agence-digitale-pme",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
    note: "Comparatif — croise intent AEO et comparatif",
  },

  {
    keyword: "peut-on auditer l'IA d'une PME en une seule journée ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Un audit IA PME complet en une journée — possible ou mythe ?",
      metaTitle: "Audit IA PME en une journée : possible ? | Axion-IA.com",
      metaDescription:
        "L'audit IA Ciblé Axion-IA.com se déroule en 1 à 2 jours pour une PME. Ce qui est inclus, ce qui reste pour la phase 2. Transparence totale.",
      h2Variants: [
        "Qu'est-ce qu'un audit IA PME peut couvrir en une journée ?",
        "Audit IA Flash vs audit IA Complet : quelle formule pour une PME ?",
      ],
    },
    urlCible: "/fr/faq/audit-ia-pme-une-journee",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
  },

  {
    keyword: "comment choisir son cabinet IA pour une PME en France ?",
    intent: "aeo",
    kbType: "guide",
    module: "audit",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Comment choisir son spécialiste IA quand on est une PME française — 7 critères objectifs",
      metaTitle: "Choisir spécialiste IA PME France | Guide Axion-IA.com",
      metaDescription:
        "7 critères pour choisir le bon spécialiste IA pour votre PME : expertise sectorielle, références, méthode, délais, prix, livrables.",
      h2Variants: [
        "Les 7 critères pour choisir un spécialiste IA adapté à une PME",
        "Questions à poser à un spécialiste IA avant de signer",
        "Les erreurs à éviter en choisissant un prestataire IA PME",
      ],
    },
    urlCible: "/fr/guides/choisir-cabinet-ia-pme-france",
    canonicalParent: "/fr/audit/pme",
    source: "manuel",
  },

  // ─────────────────────────────────────────────
  //  AUDIT × ETI
  //  Douleur : L'ETI a déjà des projets IA dispersés dans plusieurs BUs sans
  //  gouvernance, sans SSOT et sans ROI mesurable — le CODIR veut un état des lieux
  //  stratégique et une roadmap priorisée avant de voter le budget annuel.
  //  Bénéfices chiffrés réalistes :
  //    1. Cartographier 20-40 process et identifier les 5 quick wins à ROI > 3×
  //    2. Livrable de gouvernance IA (RACI, politique d'usage, conformité AI Act)
  //    3. Économies potentielles de 200-500 k€/an sur les process identifiés
  //    4. Réduire le time-to-market IA de 12 mois à 3 mois sur les chantiers prioritaires
  //    5. Aligner 3-5 BUs sur une feuille de route IA commune
  //  Questions Google naturelles :
  //    "audit IA ETI stratégique", "gouvernance IA ETI CODIR",
  //    "AI Act conformité ETI audit", "cabinet IA ETI France référence",
  //    "comment structurer la transformation IA d'une ETI"
  // ─────────────────────────────────────────────

  // ── ETI — D1 TRANSACTIONNEL ──────────────────────────────────────────────

  {
    keyword: "audit IA stratégique ETI",
    intent: "transactionnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "eti",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "Audit IA stratégique pour ETI — gouvernance, feuille de route et ROI mesurable",
      metaTitle: "Audit IA stratégique ETI | Axion-IA.com",
      metaDescription:
        "Axion-IA.com réalise l'audit IA stratégique des ETI : cartographie 20-40 process, 5 quick wins priorisés, livrable CODIR, conformité AI Act. Devis.",
      h2Variants: [
        "Qu'est-ce qu'un audit IA stratégique pour une ETI ?",
        "Contenu du livrable audit IA Axion-IA.com pour une ETI",
        "Combien de temps dure un audit IA stratégique ETI ?",
        "Comment l'audit IA s'intègre dans le cycle budgétaire d'une ETI ?",
      ],
    },
    urlCible: "/fr/audit/eti",
    canonicalParent: "/fr/audit/",
    source: "manuel",
    note: "Page pilier ETI — HEAD niveau 2, priorité 2",
  },

  {
    keyword: "cabinet IA ETI France programme transformation",
    intent: "transactionnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Spécialiste IA pour ETI — programme de transformation IA multi-BU coordonné",
      metaTitle: "Spécialiste IA pour ETI | Transformation — Axion-IA.com",
      metaDescription:
        "Axion-IA.com accompagne les ETI dans leur transformation IA : audit, gouvernance, implémentation multi-BU, conformité AI Act. Devis gratuit.",
      h2Variants: [
        "Comment un spécialiste IA coordonne-t-il la transformation d'une ETI multi-BU ?",
        "Étapes du programme de transformation IA Axion-IA.com pour ETI",
      ],
    },
    urlCible: "/fr/audit/eti",
    canonicalParent: "/fr/audit/",
    source: "manuel",
  },

  {
    keyword: "agence IA ETI audit gouvernance AI Act",
    intent: "transactionnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Audit IA et gouvernance AI Act pour ETI — anticipez le calendrier 2025-2028",
      metaTitle: "Agence IA ETI audit gouvernance AI Act | Axion-IA.com",
      metaDescription:
        "Axion-IA.com audite votre exposition à l'AI Act pour les ETI. Gouvernance IA, RACI, politique d'usage, formation équipes. Calendrier 2025-2028.",
      h2Variants: [
        "AI Act et ETI : obligations de conformité à connaître en 2026",
        "Comment l'audit IA intègre la conformité AI Act dans une ETI ?",
      ],
    },
    urlCible: "/fr/audit/eti",
    canonicalParent: "/fr/audit/",
    source: "manuel",
    note: "Calendrier AI Act 2025-2028 (haut risque annexe III reporté au 2 décembre 2027) — fort signal commercial",
  },

  {
    keyword: "devis audit IA ETI CODIR feuille de route",
    intent: "transactionnel",
    kbType: "faq",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Demandez votre devis audit IA ETI — livrable CODIR et feuille de route inclus",
      metaTitle: "Devis audit IA ETI | Livrable CODIR Axion-IA.com",
      metaDescription:
        "Devis audit IA sur mesure pour ETI. Livrable CODIR, feuille de route 12 mois, préparation à l'AI Act.",
      h2Variants: [
        "Que contient le livrable audit IA CODIR pour une ETI ?",
        "Quel budget prévoir pour un audit IA stratégique ETI ?",
      ],
    },
    urlCible: "/fr/audit/eti",
    canonicalParent: "/fr/audit/",
    source: "manuel",
  },

  {
    keyword: "prestataire IA ETI industrie aéronautique défense",
    intent: "transactionnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "eti",
    secteur: "aerospatial-defense",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Audit IA pour ETI en aéronautique et défense — souveraineté et conformité au programme",
      metaTitle: "Prestataire IA ETI aéronautique défense | Axion-IA.com",
      metaDescription:
        "Axion-IA.com accompagne les ETI aéronautique et défense : audit IA souverain, conformité RGPD/AI Act, données sensibles. Devis confidentiel.",
      h2Variants: [
        "Quelles contraintes spécifiques pour l'IA dans l'aéronautique et la défense ?",
        "Audit IA souverain pour ETI : données sensibles et conformité",
      ],
    },
    urlCible: "/fr/audit/aerospatial-defense",
    canonicalParent: "/fr/audit/",
    source: "manuel",
  },

  {
    keyword: "cabinet IA ETI Paris Lyon Bordeaux",
    intent: "transactionnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Spécialiste IA pour ETI — interventions sur site à Paris, Lyon, Bordeaux et partout en France",
      metaTitle: "Spécialiste IA ETI Paris Lyon Bordeaux | Axion-IA.com",
      metaDescription:
        "Axion-IA.com intervient sur site dans toutes les grandes villes françaises pour les ETI. Audit IA stratégique, gouvernance, implémentation. Devis gratuit.",
      h2Variants: [
        "Audit IA ETI sur site ou à distance : quelle formule choisir ?",
        "Répartition géographique des interventions Axion-IA.com pour ETI",
      ],
    },
    urlCible: "/fr/audit/eti",
    canonicalParent: "/fr/audit/",
    source: "manuel",
    note: "Sémantique locale ETI — pSEO complémentaire pour chaque ville",
  },

  // ── ETI — D2 BÉNÉFICE / ROI ──────────────────────────────────────────────

  {
    keyword: "économiser 500 000 euros par an avec l'IA dans une ETI",
    intent: "benefice",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Économies visées — le potentiel IA d'une ETI bien auditée",
      metaTitle: "Économies en ETI avec l'IA | Axion-IA.com",
      metaDescription:
        "Une ETI peut réduire ses coûts en automatisant ses process à faible valeur ajoutée. L'audit Axion-IA.com identifie les leviers.",
      h2Variants: [
        "Comment calculer le potentiel d'économies IA d'une ETI ?",
        "Les 5 postes de coûts les plus automatisables dans une ETI",
        "Exemple de démarche : une ETI industrielle face à ses coûts",
      ],
    },
    urlCible: "/fr/ressources/roi-ia-eti",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
  },

  {
    keyword: "accélérer le time-to-market d'une ETI grâce à l'IA",
    intent: "benefice",
    kbType: "implementation_playbook",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "De 12 mois à 3 mois — comment l'IA réduit le time-to-market dans les ETI",
      metaTitle: "Réduire time-to-market ETI avec l'IA | Axion-IA.com",
      metaDescription:
        "L'IA peut raccourcir le time-to-market des ETI. L'audit Axion-IA.com repère les goulots d'étranglement et les automatisations prioritaires.",
      h2Variants: [
        "Quels goulots d'étranglement l'IA peut-elle débloquer dans une ETI ?",
        "Time-to-market réduit par l'IA : exemples concrets en ETI",
      ],
    },
    urlCible: "/fr/blog/reduire-time-to-market-eti-ia",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
  },

  {
    keyword: "ROI transformation IA ETI calcul méthode",
    intent: "benefice",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Calculer le ROI de la transformation IA d'une ETI — méthode et chiffres réels",
      metaTitle: "ROI transformation IA ETI méthode calcul | Axion-IA.com",
      metaDescription:
        "Méthode de calcul du ROI IA pour ETI : coûts, gains, délais, risques. Testez vos hypothèses avec notre simulateur.",
      h2Variants: [
        "Méthode de calcul du ROI IA pour une ETI",
        "Quels indicateurs suivre pour mesurer le ROI IA d'une ETI ?",
        "Repères sur le ROI de l'IA en ETI",
      ],
    },
    urlCible: "/fr/ressources/roi-ia-eti",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
  },

  {
    keyword: "ETI automatiser service client sans perdre en qualité",
    intent: "benefice",
    kbType: "automation_recipe",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Automatisez une partie de votre service client ETI sans sacrifier la satisfaction",
      metaTitle: "Automatiser service client ETI IA | Axion-IA.com",
      metaDescription:
        "ETI : automatisez des tickets de niveau 1 avec l'IA en suivant la satisfaction. L'audit Axion-IA.com identifie les requêtes automatisables.",
      h2Variants: [
        "Quelles requêtes client une ETI peut-elle déléguer à l'IA ?",
        "Chatbot IA vs service client humain : comment trouver le bon équilibre ?",
      ],
    },
    urlCible: "/fr/guides/automatiser-service-client-eti-ia",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
  },

  {
    keyword: "ETI aligner toutes les BUs sur une stratégie IA commune",
    intent: "benefice",
    kbType: "implementation_playbook",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Alignez toutes vos BUs sur une stratégie IA commune — sans perdre 18 mois",
      metaTitle: "Aligner BUs stratégie IA commune ETI | Axion-IA.com",
      metaDescription:
        "L'audit IA stratégique Axion-IA.com produit une feuille de route partagée pour toutes les BUs d'une ETI. Gouvernance, priorisation, Quick Wins.",
      h2Variants: [
        "Comment fédérer les BUs d'une ETI autour d'une stratégie IA commune ?",
        "Les erreurs à éviter quand on déploie l'IA dans une ETI multi-BU",
      ],
    },
    urlCible: "/fr/blog/aligner-bus-strategie-ia-eti",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
  },

  {
    keyword: "réduire la masse salariale indirecte ETI par l'automatisation IA",
    intent: "benefice",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Réduire la masse salariale indirecte d'une ETI — le levier IA sans licenciement",
      metaTitle: "Réduire masse salariale indirecte ETI IA | Axion-IA.com",
      metaDescription:
        "L'IA permet de réduire la masse salariale indirecte (admin, support, back-office) sans licencier : redistribution vers des tâches à valeur ajoutée.",
      h2Variants: [
        "Comment l'IA réduit-elle la masse salariale indirecte dans une ETI ?",
        "Redistribution des tâches vs réduction d'effectifs : le vrai impact de l'IA",
      ],
    },
    urlCible: "/fr/blog/reduire-masse-salariale-indirecte-eti-ia",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
  },

  {
    keyword: "ETI IA achats approvisionnement optimisation coûts",
    intent: "benefice",
    kbType: "automation_recipe",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Optimisez vos achats et approvisionnements ETI avec l'IA pour réduire les coûts",
      metaTitle: "ETI IA optimisation achats approvisionnements | Axion-IA.com",
      metaDescription:
        "IA pour achats ETI : négociation assistée, prévision de la demande, optimisation des stocks. L'audit Axion-IA.com identifie vos leviers.",
      h2Variants: [
        "Comment l'IA optimise-t-elle les achats dans une ETI ?",
        "Prévision de demande IA pour optimiser les approvisionnements d'une ETI",
      ],
    },
    urlCible: "/fr/guides/optimiser-achats-eti-ia",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
  },

  // ── ETI — D3 INFORMATIONNEL ──────────────────────────────────────────────

  {
    keyword: "comment structurer la transformation IA d'une ETI",
    intent: "informationnel",
    kbType: "implementation_playbook",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Comment structurer la transformation IA d'une ETI — playbook en 6 phases",
      metaTitle: "Structurer transformation IA ETI | Playbook Axion-IA.com",
      metaDescription:
        "Playbook transformation IA pour ETI : audit, gouvernance, quick wins, déploiement multi-BU, conformité AI Act, mesure ROI. Guide complet 2026.",
      h2Variants: [
        "Phase 1 : l'audit IA stratégique comme point de départ",
        "Phase 2 : gouvernance IA et RACI pour une ETI",
        "Phase 3 : quick wins et POCs pour prouver la valeur de l'IA",
      ],
    },
    urlCible: "/fr/guides/structurer-transformation-ia-eti",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
  },

  {
    keyword: "gouvernance IA ETI CODIR bonnes pratiques 2026",
    intent: "informationnel",
    kbType: "guide",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Gouvernance IA en ETI — les bonnes pratiques CODIR pour 2026",
      metaTitle: "Gouvernance IA ETI CODIR 2026 | Axion-IA.com",
      metaDescription:
        "Comment mettre en place une gouvernance IA robuste dans une ETI ? RACI, politique d'usage, comité IA, reporting CODIR. Guide complet 2026.",
      h2Variants: [
        "Qu'est-ce qu'une gouvernance IA dans une ETI ?",
        "RACI IA ETI : qui fait quoi dans la transformation IA ?",
        "Politique d'usage IA pour une ETI : que doit-elle contenir ?",
      ],
    },
    urlCible: "/fr/guides/gouvernance-ia-eti-codir-2026",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
  },

  {
    keyword: "AI Act impact sur les ETI françaises 2026",
    intent: "informationnel",
    kbType: "guide",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Impact de l'AI Act sur les ETI françaises en 2026 : ce qui s'applique, ce qui est reporté",
      metaTitle: "AI Act impact ETI françaises 2026 | Axion-IA.com",
      metaDescription:
        "L'AI Act s'applique par étapes de 2025 à 2028. Ce qu'une ETI française peut préparer : inventaire et classification des systèmes IA",
      h2Variants: [
        "Quelles obligations l'AI Act impose-t-il aux ETI en 2026 ?",
        "Comment une ETI peut-elle se mettre en conformité AI Act ?",
        "Calendrier AI Act : ce que les ETI doivent anticiper d'ici décembre 2027",
      ],
    },
    urlCible: "/fr/guides/ai-act-impact-eti-france-2026",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
    note: "Calendrier AI Act 2025-2028 (haut risque annexe III reporté au 2 décembre 2027) — article à publier en priorité",
  },

  {
    keyword: "intelligence artificielle ETI secteur banque assurance",
    intent: "informationnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "eti",
    secteur: "banque-finance",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "IA pour les ETI du secteur banque et assurance — use cases et conformité RGPD",
      metaTitle: "IA ETI banque assurance France | Axion-IA.com 2026",
      metaDescription:
        "Axion-IA.com accompagne les ETI banque et assurance : scoring automatisé, détection fraude, conformité RGPD/AI Act. Audit sectoriel dédié.",
      h2Variants: [
        "Cas d'usage IA dans les ETI du secteur banque et assurance",
        "Conformité RGPD et AI Act pour les ETI financières qui déploient l'IA",
      ],
    },
    urlCible: "/fr/audit/banque-finance",
    canonicalParent: "/fr/audit/",
    source: "manuel",
  },

  {
    keyword: "IA pour ETI secteur santé et dispositifs médicaux",
    intent: "informationnel",
    kbType: "industry_use_case",
    module: "audit",
    cible: "eti",
    secteur: "sante-biotech",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "IA pour les ETI de la santé et des dispositifs médicaux — conformité et performance",
      metaTitle: "IA ETI santé dispositifs médicaux | Axion-IA.com 2026",
      metaDescription:
        "Axion-IA.com audite les ETI santé et medtech : IA de diagnostic, automatisation administrative, conformité CE/MDR et AI Act. Experts sectoriels.",
      h2Variants: [
        "Quels cas d'usage IA sont pertinents pour une ETI de la santé ?",
        "AI Act et santé : obligations spécifiques pour les ETI medtech",
      ],
    },
    urlCible: "/fr/audit/sante-biotech",
    canonicalParent: "/fr/audit/",
    source: "manuel",
  },

  {
    keyword: "comment déployer l'IA dans une ETI sans tout refaire",
    intent: "informationnel",
    kbType: "implementation_playbook",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Déployer l'IA dans une ETI sans tout refaire — la méthode incrémentale",
      metaTitle: "Déployer IA ETI sans refonte système | Axion-IA.com",
      metaDescription:
        "L'IA peut s'intégrer aux systèmes existants d'une ETI sans tout refaire. La méthode Axion-IA.com : audit → connecteurs → quick wins → extension.",
      h2Variants: [
        "L'IA peut-elle s'intégrer aux systèmes legacy d'une ETI ?",
        "Méthode incrémentale de déploiement IA dans une ETI",
        "Quick wins IA dans une ETI : par où commencer sans risque ?",
      ],
    },
    urlCible: "/fr/guides/deployer-ia-eti-sans-refonte",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
  },

  // ── ETI — D4 AEO / QUESTIONS ─────────────────────────────────────────────

  {
    keyword: "quelle différence entre audit IA PME et audit IA ETI ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Audit IA PME vs audit IA ETI — en quoi diffèrent-ils vraiment ?",
      metaTitle: "Audit IA PME vs ETI : différences | Axion-IA.com FAQ",
      metaDescription:
        "L'audit IA en PME est une analyse ciblée ; en ETI, une cartographie stratégique multi-activités avec livrable CODIR. Comparatif.",
      h2Variants: [
        "En quoi un audit IA ETI diffère-t-il d'un audit IA PME ?",
        "Durée, coût, livrable : comparatif audit IA PME vs ETI",
      ],
    },
    urlCible: "/fr/faq/audit-ia-pme-vs-eti-differences",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
  },

  {
    keyword: "combien coûte un audit IA pour une ETI ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Combien coûte un audit IA pour une ETI ? — Fourchettes et variables de prix",
      metaTitle: "Prix audit IA ETI : combien ça coûte ? | Axion-IA.com",
      metaDescription:
        "Le coût d'un audit IA stratégique pour ETI dépend de la taille et du périmètre. Devis écrit après un échange, en toute transparence.",
      h2Variants: [
        "Quelles variables font varier le prix d'un audit IA ETI ?",
        "Quel budget total prévoir pour l'ensemble de la transformation IA d'une ETI ?",
      ],
    },
    urlCible: "/fr/faq/combien-coute-audit-ia-eti",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
  },

  {
    keyword: "faut-il un Chief AI Officer dans une ETI ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Faut-il recruter un Chief AI Officer pour transformer une ETI ? — La vraie réponse",
      metaTitle: "Chief AI Officer ETI : nécessaire ? | Axion-IA.com FAQ",
      metaDescription:
        "Pas forcément. L'audit Axion-IA.com peut jouer le rôle de CAIO externe le temps de la transformation, avant d'internaliser les compétences IA.",
      h2Variants: [
        "Quel est le rôle d'un Chief AI Officer dans une ETI ?",
        "CAIO externe vs CAIO interne : quelle formule pour une ETI en transformation IA ?",
      ],
    },
    urlCible: "/fr/faq/chief-ai-officer-eti-necessaire",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
  },

  {
    keyword: "comment mesurer la maturité IA d'une ETI ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Comment mesurer la maturité IA de votre ETI — grille d'évaluation en 5 dimensions",
      metaTitle: "Mesurer maturité IA ETI | Grille Axion-IA.com FAQ",
      metaDescription:
        "Grille de maturité IA ETI en 5 dimensions : stratégie, données, compétences, process, gouvernance. Positionnez votre ETI en 15 minutes.",
      h2Variants: [
        "Les 5 dimensions de la maturité IA d'une ETI",
        "Comment utiliser un assessment de maturité IA dans une ETI ?",
      ],
    },
    urlCible: "/fr/faq/mesurer-maturite-ia-eti",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
  },

  {
    keyword: "combien de temps dure un audit IA stratégique pour une ETI ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Audit IA stratégique pour une ETI : quelle durée prévoir ?",
      metaTitle: "Durée audit IA ETI | Axion-IA.com FAQ",
      metaDescription:
        "L'audit IA stratégique Axion-IA.com pour ETI dure 2 à 3 semaines (ateliers + analyse + livrable). Périmètre adapté selon la taille de l'ETI.",
      h2Variants: [
        "Déroulement d'un audit IA stratégique pour une ETI sur 3 semaines",
        "Quels interlocuteurs ETI sont mobilisés pendant l'audit IA ?",
      ],
    },
    urlCible: "/fr/faq/duree-audit-ia-strategique-eti",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
  },

  {
    keyword: "est-ce qu'une ETI peut exiger des garanties de résultats à un cabinet IA ?",
    intent: "aeo",
    kbType: "faq",
    module: "audit",
    cible: "eti",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Que peut-on attendre par contrat d'un spécialiste IA pour une ETI ?",
      metaTitle: "Engagements d'un spécialiste IA pour ETI | Axion-IA.com FAQ",
      metaDescription:
        "Oui, dans certaines conditions. Axion-IA.com propose des jalons contractuels liés aux livrables.",
      h2Variants: [
        "Que peut-on contractualiser avec un spécialiste IA pour une ETI ?",
        "Jalons et indicateurs : comment cadrer un contrat IA en ETI ?",
      ],
    },
    urlCible: "/fr/faq/garanties-resultats-cabinet-ia-eti",
    canonicalParent: "/fr/audit/eti",
    source: "manuel",
  },
];
