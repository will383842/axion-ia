/**
 * Keyword Seeds — Mode G Phase 6 : Sectoriels (8 secteurs) + Coaching 1-to-1
 *
 * Généré 2026-05-20 · PROMPT-KEYWORD-STRATEGY-MASTER-V1 v1.2
 *
 * Exports :
 *   - KW_SECTORIELS_G6  (~75 seeds, intent="sectoriel")
 *   - KW_COACHING_G6    (~10 seeds, module="coaching-1-to-1")
 *
 * Slugs secteur : valeurs libres alignées sur `src/content/knowledge/sector-tags.ts`
 * Règle anti-cannibalisation R5 : h1 ≠ keyword brut.
 * Règle niveau/priorité : niveau 1 + priorite 1 = interdit (HEAD attaque).
 */

import type { KeywordSeed } from "./types";

// ─────────────────────────────────────────────────────────────────────────────
// SECTEUR 1 — JURIDIQUE (10 seeds)
// URL cible : /fr/secteurs/juridique | /fr/interventions-formations/juridique
// ─────────────────────────────────────────────────────────────────────────────

const KW_JURIDIQUE: KeywordSeed[] = [
  {
    keyword: "IA pour cabinet d'avocats France",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "interventions-formations",
    cible: "pme",
    secteur: "juridique",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Comment les cabinets d'avocats peuvent gagner du temps grâce à l'IA",
      metaTitle: "IA pour cabinet d'avocats — Axion-IA.com France",
      metaDescription:
        "Axion-IA.com déploie l'IA dans les cabinets d'avocats : rédaction, recherche juridique, conformité.",
      h2Variants: [
        "Quels cas d'usage IA pour un cabinet d'avocats ?",
        "Formation IA pour juristes : ce que change Claude en pratique",
        "ROI de l'IA dans un cabinet juridique : chiffres réels",
      ],
    },
    urlCible: "/fr/secteurs/juridique",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "schema.org: LegalService + FAQPage ; keyword secondaire : logiciel IA avocat",
  },
  {
    keyword: "automatiser rédaction contrats IA avocat",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "juridique",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Rédiger vos contrats plus vite avec l'IA — guide pratique avocat",
      metaTitle: "Automatiser rédaction contrats IA avocat — Axion-IA.com",
      metaDescription:
        "Pipeline IA pour rédiger, réviser et harmoniser vos contrats juridiques. Déploiement clé en main par Axion-IA.com, spécialiste IA B2B France.",
      h2Variants: [
        "Étapes pour automatiser la rédaction de contrats avec l'IA",
        "Quels types de contrats passer en autopilote ?",
        "Risques et garde-fous : l'avocat garde le dernier mot",
      ],
    },
    urlCible: "/fr/secteurs/juridique",
    canonicalParent: "/fr/secteurs/juridique",
    source: "manuel",
    note: "automation_recipe ; mots secondaires : outil rédaction contrat IA, LLM juridique",
  },
  {
    keyword: "formation IA juriste",
    intent: "sectoriel",
    kbType: "intervention_module",
    module: "interventions-formations",
    cible: "pme",
    secteur: "juridique",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Formation IA pour juristes : maîtriser Claude et les LLM en cabinet",
      metaTitle: "Formation IA juriste — Axion-IA.com spécialiste IA B2B",
      metaDescription:
        "Formation IA sur mesure pour juristes et avocats : prompting, recherche documentaire, conformité RGPD. En présentiel.",
      h2Variants: [
        "Programme formation IA juriste — 1 jour intensif",
        "Ce que les juristes apprennent vraiment sur l'IA",
        "Attestation de formation IA et reconnaissance barreau",
      ],
    },
    urlCible: "/fr/interventions-formations/juridique",
    canonicalParent: "/fr/interventions-formations",
    source: "manuel",
    note: "schema.org: EducationEvent ; mots secondaires : formation IA équipe juridique",
  },
  {
    keyword: "formation IA équipe juridique",
    intent: "sectoriel",
    kbType: "intervention_module",
    module: "interventions-formations",
    cible: "eti",
    secteur: "juridique",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Déployer l'IA dans toute votre équipe juridique — formation collective Axion-IA.com",
      metaTitle: "Formation IA équipe juridique PME & ETI — Axion-IA.com",
      metaDescription:
        "Formez vos juristes, paralégaux et secrétaires juridiques à l'IA. Session sur site, cas concrets du métier.",
      h2Variants: [
        "Pourquoi former l'équipe entière plutôt que 1 référent ?",
        "Modules adaptés : juriste, paralégal, secrétariat",
      ],
    },
    urlCible: "/fr/interventions-formations/juridique",
    canonicalParent: "/fr/interventions-formations",
    source: "manuel",
  },
  {
    keyword: "audit IA cabinet juridique",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "audit",
    cible: "pme",
    secteur: "juridique",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Audit IA pour cabinet juridique : identifier vos gains rapides",
      metaTitle: "Audit IA cabinet juridique — Axion-IA.com France",
      metaDescription:
        "Audit IA pour cabinets d'avocats et études notariales : processus automatisables, retour estimé, feuille de route.",
      h2Variants: [
        "Déroulé de l'audit IA en cabinet juridique",
        "Processus les plus automatisables dans un cabinet",
        "Rapport d'audit : ce que vous recevez exactement",
      ],
    },
    urlCible: "/fr/audit/juridique",
    canonicalParent: "/fr/audit",
    source: "manuel",
  },
  {
    keyword: "IA pour notaire France",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "interventions-formations",
    cible: "pme",
    secteur: "juridique",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "L'IA dans l'étude notariale : cas d'usage concrets",
      metaTitle: "IA pour notaire France — spécialiste IA Axion-IA.com",
      metaDescription:
        "Axion-IA.com accompagne les notaires dans l'adoption de l'IA : actes, recherche cadastrale, accueil des clients, dans le respect du RGPD.",
      h2Variants: [
        "3 usages IA immédiatement déployables en étude notariale",
        "Sécurité et confidentialité : l'IA dans le secret professionnel notarial",
        "Formation IA notaire : à quoi s'attendre ?",
      ],
    },
    urlCible: "/fr/secteurs/juridique",
    canonicalParent: "/fr/secteurs/juridique",
    source: "manuel",
  },
  {
    keyword: "agence IA juridique",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "transversal",
    cible: "pme",
    secteur: "juridique",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com, l'agence IA spécialisée secteur juridique",
      metaTitle: "Agence IA juridique France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com, spécialiste IA B2B pour les professionnels du droit : audit, formation, implémentation et codage sur mesure.",
      h2Variants: [
        "Pourquoi choisir une agence IA spécialisée plutôt qu'un généraliste ?",
        "Nos références secteur juridique",
        "Services IA pour cabinets d'avocats, notaires et juristes d'entreprise",
      ],
    },
    urlCible: "/fr/secteurs/juridique",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "positionnement dual cabinet/agence IA",
  },
  {
    keyword: "intelligence artificielle droit des affaires",
    intent: "sectoriel",
    kbType: "industry_use_case",
    module: "interventions-formations",
    cible: "eti",
    secteur: "juridique",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "IA et droit des affaires : automatiser la veille, les contrats et la conformité",
      metaTitle: "Intelligence artificielle droit des affaires — Axion-IA.com",
      metaDescription:
        "Comment les équipes juridiques ETI utilisent l'IA pour la veille réglementaire, la M&A due diligence et la gestion contractuelle. Guide complet.",
      h2Variants: [
        "IA et due diligence M&A : gain de temps réel",
        "Veille réglementaire automatisée avec les LLM",
        "Conformité RGPD et AI Act pour les équipes juridiques",
      ],
    },
    urlCible: "/fr/secteurs/juridique",
    canonicalParent: "/fr/secteurs/juridique",
    source: "manuel",
  },
  {
    keyword: "résumé automatique documents juridiques IA",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "juridique",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Résumer automatiquement vos documents juridiques avec l'IA — guide technique",
      metaTitle: "Résumé automatique documents juridiques IA — Axion-IA.com",
      metaDescription:
        "Pipeline IA pour résumer contrats, décisions, actes et jurisprudence. Déploiement sécurisé, avec attention à la souveraineté des données.",
      h2Variants: [
        "Quelle technologie pour résumer les documents juridiques ?",
        "Précision et risques : comment valider les résumés IA",
        "Intégration dans votre workflow cabinet existant",
      ],
    },
    urlCible: "/fr/secteurs/juridique",
    canonicalParent: "/fr/secteurs/juridique",
    source: "manuel",
  },
  {
    keyword: "combien d'heures l'IA économise dans un cabinet d'avocats ?",
    intent: "sectoriel",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "pme",
    secteur: "juridique",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "IA en cabinet d'avocats : combien d'heures économisées par associé et par mois ?",
      metaTitle: "Heures économisées IA cabinet avocats — Axion-IA.com",
      metaDescription:
        "Calculez le gain horaire réel de l'IA dans votre cabinet : rédaction, recherche, administratif. Données issues de nos déploiements France 2025-2026.",
      h2Variants: [
        "Temps économisé : ce qui le fait varier selon la spécialité",
        "Quels postes bénéficient le plus de l'IA en cabinet ?",
        "Calculateur ROI IA cabinet d'avocats — estimez votre gain",
      ],
    },
    urlCible: "/fr/secteurs/juridique",
    canonicalParent: "/fr/secteurs/juridique",
    source: "manuel",
    note: "intent AEO/question ; schema.org FAQPage + Article",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// SECTEUR 2 — COMPTABILITÉ / EXPERTISE COMPTABLE (10 seeds)
// URL cible : /fr/secteurs/expertise-comptable
// ─────────────────────────────────────────────────────────────────────────────

const KW_COMPTABILITE: KeywordSeed[] = [
  {
    keyword: "IA pour expert-comptable France",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "interventions-formations",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "L'IA au service des experts-comptables : gains concrets et déploiement rapide",
      metaTitle: "IA pour expert-comptable France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com accompagne les cabinets d'expertise comptable dans l'IA : saisie, liasse, relances.",
      h2Variants: [
        "Quels processus comptables automatiser en priorité avec l'IA ?",
        "IA et secret professionnel comptable : sécurité des données",
        "Experts-comptables : utiliser l'IA au quotidien",
      ],
    },
    urlCible: "/fr/secteurs/expertise-comptable",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "schema.org: AccountingService + FAQPage",
  },
  {
    keyword: "automatisation saisie comptable IA",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Automatiser la saisie comptable avec l'IA : pipeline complet en 3 étapes",
      metaTitle: "Automatisation saisie comptable IA — Axion-IA.com France",
      metaDescription:
        "De la facture PDF à l'écriture comptable sans intervention humaine. Déploiement IA clé en main par Axion-IA.com, compatible EBP, Sage, Cegid.",
      h2Variants: [
        "Comment l'IA lit et catégorise vos factures fournisseurs",
        "Intégration avec votre logiciel comptable existant",
        "Contrôle qualité et gestion des exceptions automatisées",
      ],
    },
    urlCible: "/fr/secteurs/expertise-comptable",
    canonicalParent: "/fr/secteurs/expertise-comptable",
    source: "manuel",
  },
  {
    keyword: "formation IA cabinet comptable",
    intent: "sectoriel",
    kbType: "intervention_module",
    module: "interventions-formations",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Formation IA pour cabinet comptable : passer de spectateur à opérateur en 1 jour",
      metaTitle: "Formation IA cabinet comptable — Axion-IA.com",
      metaDescription:
        "Formation IA sur mesure pour experts-comptables et collaborateurs : automatisation, prompting, conformité OEC. Présentiel ou distanciel.",
      h2Variants: [
        "Programme formation IA expert-comptable — contenu détaillé",
        "L'OEC et la formation IA : recommandations et bonnes pratiques",
        "Exercices pratiques : votre propre cabinet en cas d'usage",
      ],
    },
    urlCible: "/fr/interventions-formations/expertise-comptable",
    canonicalParent: "/fr/interventions-formations",
    source: "manuel",
  },
  {
    keyword: "audit IA cabinet expertise comptable",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "audit",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Audit IA cabinet d'expertise comptable : cartographier vos pistes de gains",
      metaTitle: "Audit IA cabinet expertise comptable — Axion-IA.com",
      metaDescription:
        "Axion-IA.com audite les processus de votre cabinet comptable et identifie les automatisations à fort retour attendu.",
      h2Variants: [
        "Ce qu'on analyse lors d'un audit IA cabinet comptable",
        "Processus les plus automatisables : saisie, liasse, relances, reporting",
        "Feuille de route post-audit : par où commencer ?",
      ],
    },
    urlCible: "/fr/audit/expertise-comptable",
    canonicalParent: "/fr/audit",
    source: "manuel",
  },
  {
    keyword: "agence IA comptabilité PME",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "transversal",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Axion-IA.com, l'agence IA dédiée aux cabinets comptables et PME",
      metaTitle: "Agence IA comptabilité PME — Axion-IA.com France",
      metaDescription:
        "Spécialiste IA de la comptabilité des PME : audit, formation, implémentation des LLM et automatisation des workflows financiers.",
      h2Variants: [
        "Pourquoi une agence IA comptabilité spécialisée fait la différence",
        "Nos déploiements IA dans des cabinets comptables",
        "Services IA pour cabinets de 2 à 30 collaborateurs",
      ],
    },
    urlCible: "/fr/secteurs/expertise-comptable",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
  },
  {
    keyword: "IA pour liasse fiscale automatisation",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Automatiser la préparation de la liasse fiscale avec l'IA : guide 2026",
      metaTitle: "IA liasse fiscale automatisation — Axion-IA.com",
      metaDescription:
        "Réduisez le temps de production de la liasse fiscale grâce à un pipeline IA déployé par Axion-IA.com.",
      h2Variants: [
        "Quelles étapes de la liasse fiscale sont automatisables par l'IA ?",
        "Risques et contrôles : l'expert garde la main sur la signature",
        "Intégration liasse fiscale IA avec Cegid, Sage et ACD",
      ],
    },
    urlCible: "/fr/secteurs/expertise-comptable",
    canonicalParent: "/fr/secteurs/expertise-comptable",
    source: "manuel",
  },
  {
    keyword: "intelligence artificielle expert-comptable",
    intent: "sectoriel",
    kbType: "industry_use_case",
    module: "transversal",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Intelligence artificielle et expertise comptable : ce qui change vraiment en 2026",
      metaTitle: "Intelligence artificielle expert-comptable 2026",
      metaDescription:
        "État de l'art de l'IA pour les experts-comptables en France : outils, usages, risques, conformité OEC. Guide complet par Axion-IA.com.",
      h2Variants: [
        "Quels LLM pour les experts-comptables en 2026 ?",
        "L'IA remplace-t-elle l'expert-comptable ? La vraie réponse",
        "Conformité OEC et usage de l'IA : ce que dit la doctrine",
      ],
    },
    urlCible: "/fr/secteurs/expertise-comptable",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "intent informationnel/sectoriel ; schema.org Article + FAQPage",
  },
  {
    keyword: "automatiser les relances comptables IA",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "tpe",
    secteur: "conseil-affaires",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Automatiser les relances clients impayés avec l'IA : zéro oubli, 0 stress",
      metaTitle: "Automatiser relances comptables IA — Axion-IA.com",
      metaDescription:
        "Pipeline IA de relances comptables : détection des impayés, e-mail personnalisé, envoi automatisé, escalade.",
      h2Variants: [
        "Comment l'IA rédige des relances personnalisées sans friction client",
        "Paramétrer les seuils et escalades automatiques",
        "Taux d'encaissement et délai moyen de paiement : quoi mesurer",
      ],
    },
    urlCible: "/fr/secteurs/expertise-comptable",
    canonicalParent: "/fr/secteurs/expertise-comptable",
    source: "manuel",
  },
  {
    keyword: "ROI IA cabinet comptable",
    intent: "sectoriel",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "ROI de l'IA dans un cabinet comptable : la méthode de calcul",
      metaTitle: "ROI IA cabinet comptable — Axion-IA.com France",
      metaDescription:
        "Calculez le retour sur investissement de l'IA pour votre cabinet : coût, gains horaires, chiffre d'affaires libéré. Données réelles 2025-2026.",
      h2Variants: [
        "Modèle de calcul ROI IA pour cabinets comptables",
        "ROI de l'IA : petits et grands cabinets",
        "Délai de retour sur investissement IA moyen en expertise comptable",
      ],
    },
    urlCible: "/fr/secteurs/expertise-comptable",
    canonicalParent: "/fr/secteurs/expertise-comptable",
    source: "manuel",
  },
  {
    keyword: "comment l'IA aide les experts-comptables ?",
    intent: "sectoriel",
    kbType: "faq",
    module: "transversal",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Comment l'IA aide les experts-comptables au quotidien ? 7 exemples concrets",
      metaTitle: "Comment l'IA aide les experts-comptables ? — Axion-IA.com",
      metaDescription:
        "De la saisie aux relances en passant par la liasse fiscale : 7 façons dont l'IA transforme le quotidien des experts-comptables en France.",
      h2Variants: [
        "1. Automatiser la saisie comptable",
        "2. Préparer la liasse fiscale plus vite",
        "7. Générer des analyses financières narratives",
      ],
    },
    urlCible: "/fr/secteurs/expertise-comptable",
    canonicalParent: "/fr/secteurs/expertise-comptable",
    source: "manuel",
    note: "AEO fort ; intent question directe ; schema.org FAQPage",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// SECTEUR 3 — BTP / CONSTRUCTION (10 seeds)
// URL cible : /fr/secteurs/btp-construction
// Slug secteur canonique : "construction-btp"
// ─────────────────────────────────────────────────────────────────────────────

const KW_BTP: KeywordSeed[] = [
  {
    keyword: "IA pour entreprise BTP France",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "interventions-formations",
    cible: "pme",
    secteur: "construction-btp",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "L'IA dans les entreprises BTP : gain de temps, moins d'erreurs, plus de marges",
      metaTitle: "IA pour entreprise BTP France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com déploie l'IA dans les entreprises du bâtiment et des travaux publics : devis, planning, gestion de chantier.",
      h2Variants: [
        "Quels processus BTP automatiser avec l'IA en priorité ?",
        "IA et sécurité chantier : conformité et documentation automatisée",
        "Entrepreneurs du BTP : comment adopter l'IA",
      ],
    },
    urlCible: "/fr/secteurs/btp-construction",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "schema.org: HomeAndConstructionBusiness + FAQPage",
  },
  {
    keyword: "automatisation devis chantier IA",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "construction-btp",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Générer des devis chantier avec l'IA : de 4 h à 20 min par devis",
      metaTitle: "Automatisation devis chantier IA — Axion-IA.com France",
      metaDescription:
        "Pipeline IA pour générer des devis travaux précis en quelques minutes : lecture plans, métrés, prix matériaux, mise en page. Déployé par Axion-IA.com.",
      h2Variants: [
        "Comment l'IA lit un plan de chantier et génère un devis",
        "Intégration avec vos logiciels devis BTP (Batigest, EBP Bâtiment…)",
        "Précision et validation humaine : le conducteur garde la main",
      ],
    },
    urlCible: "/fr/secteurs/btp-construction",
    canonicalParent: "/fr/secteurs/btp-construction",
    source: "manuel",
  },
  {
    keyword: "formation IA conducteur de travaux",
    intent: "sectoriel",
    kbType: "intervention_module",
    module: "interventions-formations",
    cible: "pme",
    secteur: "construction-btp",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Formation IA pour conducteur de travaux : planifier, piloter et documenter plus vite",
      metaTitle: "Formation IA conducteur de travaux — Axion-IA.com",
      metaDescription:
        "Formation pratique IA dédiée aux conducteurs de travaux : planning, rapports de chantier, suivi sous-traitants. 1 jour sur site, cas réels.",
      h2Variants: [
        "Programme formation IA conducteur de travaux — contenu et durée",
        "IA et planification chantier : exercice pratique en temps réel",
      ],
    },
    urlCible: "/fr/interventions-formations/btp-construction",
    canonicalParent: "/fr/interventions-formations",
    source: "manuel",
  },
  {
    keyword: "IA gestion de chantier PME",
    intent: "sectoriel",
    kbType: "industry_use_case",
    module: "implementation",
    cible: "pme",
    secteur: "construction-btp",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "IA et gestion de chantier PME : 5 cas d'usage opérationnels en 2026",
      metaTitle: "IA gestion chantier PME — Axion-IA.com France",
      metaDescription:
        "Planning, documents de sécurité, comptes rendus de chantier, suivi des marchés : comment les PME du BTP utilisent l'IA au quotidien.",
      h2Variants: [
        "Automatiser les comptes rendus de chantier avec l'IA",
        "Suivi des sous-traitants et fournisseurs avec l'IA",
        "IA et plan de prévention : conformité sécurité accélérée",
      ],
    },
    urlCible: "/fr/secteurs/btp-construction",
    canonicalParent: "/fr/secteurs/btp-construction",
    source: "manuel",
  },
  {
    keyword: "agence IA BTP construction",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "transversal",
    cible: "pme",
    secteur: "construction-btp",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com, le spécialiste IA du secteur BTP et construction",
      metaTitle: "Agence IA BTP construction France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com est le spécialiste IA B2B du BTP : audit, formation, implémentation et automatisation pour les entreprises du bâtiment.",
      h2Variants: [
        "Pourquoi choisir un spécialiste IA du BTP ?",
        "Nos références secteur bâtiment et construction",
        "Services IA pour PME BTP de 5 à 200 salariés",
      ],
    },
    urlCible: "/fr/secteurs/btp-construction",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
  },
  {
    keyword: "intelligence artificielle construction France",
    intent: "sectoriel",
    kbType: "industry_use_case",
    module: "transversal",
    cible: "eti",
    secteur: "construction-btp",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "Intelligence artificielle et construction en France : état des lieux 2026",
      metaTitle: "IA construction BTP France 2026 | Axion-IA.com",
      metaDescription:
        "Panorama complet de l'IA dans le BTP français : maturité, cas d'usage, acteurs, réglementation et perspectives 2026-2028. Guide Axion-IA.com.",
      h2Variants: [
        "Maturité digitale des entreprises BTP françaises en 2026",
        "Quels acteurs IA ciblent le secteur construction ?",
        "IA et BIM : complémentarité ou substitution ?",
      ],
    },
    urlCible: "/fr/secteurs/btp-construction",
    canonicalParent: "/fr/secteurs/btp-construction",
    source: "manuel",
  },
  {
    keyword: "automatiser planning chantier avec IA",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "construction-btp",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Automatiser le planning chantier avec l'IA : réduction des retards dès le mois 1",
      metaTitle: "Automatiser planning chantier IA — Axion-IA.com France",
      metaDescription:
        "L'IA optimise votre planning chantier en temps réel : anticipation retards, réaffectation ressources, alertes sous-traitants. Déployé par Axion-IA.com.",
      h2Variants: [
        "Comment l'IA génère un planning chantier optimisé",
        "Alertes automatiques : retards, météo, disponibilité matériaux",
        "Intégration planning IA avec MS Project et outils BTP existants",
      ],
    },
    urlCible: "/fr/secteurs/btp-construction",
    canonicalParent: "/fr/secteurs/btp-construction",
    source: "manuel",
  },
  {
    keyword: "IA pour artisan bâtiment",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "interventions-formations",
    cible: "tpe",
    secteur: "construction-btp",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "L'IA pour l'artisan du bâtiment : devis, relances et planning en moins de temps",
      metaTitle: "IA pour artisan bâtiment — Axion-IA.com France",
      metaDescription:
        "Même sans DSI, les artisans du bâtiment adoptent l'IA : devis automatiques, relances clients, planning simplifié. Accompagnement clé en main Axion-IA.com.",
      h2Variants: [
        "3 outils IA immédiatement utilisables par un artisan",
        "IA pour TPE du bâtiment : des solutions simples à prendre en main",
        "Exemple : un artisan plombier qui veut alléger son administratif",
      ],
    },
    urlCible: "/fr/secteurs/btp-construction",
    canonicalParent: "/fr/secteurs/btp-construction",
    source: "manuel",
  },
  {
    keyword: "audit IA entreprise BTP",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "audit",
    cible: "pme",
    secteur: "construction-btp",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Audit IA pour entreprise du BTP : repérer vos gains prioritaires",
      metaTitle: "Audit IA entreprise BTP — Axion-IA.com France",
      metaDescription:
        "Audit IA pour PME du bâtiment : processus automatisables, retour estimé, feuille de route.",
      h2Variants: [
        "Déroulé d'un audit IA PME BTP",
        "Processus BTP les plus rentables à automatiser",
        "Ce que contient votre rapport d'audit IA",
      ],
    },
    urlCible: "/fr/audit/btp-construction",
    canonicalParent: "/fr/audit",
    source: "manuel",
  },
  {
    keyword: "combien l'IA fait économiser dans le BTP ?",
    intent: "sectoriel",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "pme",
    secteur: "construction-btp",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Combien l'IA fait économiser dans le BTP ? Chiffres réels 2026",
      metaTitle: "Économies IA secteur BTP — Axion-IA.com France",
      metaDescription:
        "Ce que l'IA peut faire économiser à une entreprise du BTP dépend de sa taille et de ses process. Simulateur ROI Axion-IA.com.",
      h2Variants: [
        "Gains IA par poste : devis, planning, admin, sécurité",
        "Calculateur ROI IA BTP — estimez votre gain annuel",
        "Cas concrets : PME BTP et leurs économies IA réelles",
      ],
    },
    urlCible: "/fr/secteurs/btp-construction",
    canonicalParent: "/fr/secteurs/btp-construction",
    source: "manuel",
    note: "AEO fort ; schema.org FAQPage + Article",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// SECTEUR 4 — IT / NUMÉRIQUE (10 seeds)
// URL cible : /fr/secteurs/it-numerique
// Slug secteur canonique : "it-numerique"
// ─────────────────────────────────────────────────────────────────────────────

const KW_IT: KeywordSeed[] = [
  {
    keyword: "IA pour ESN France",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "interventions-formations",
    cible: "eti",
    secteur: "it-numerique",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "L'IA dans les ESN françaises : productivité dev, avant-vente et delivery accélérés",
      metaTitle: "IA pour ESN France — Axion-IA.com spécialiste IA B2B",
      metaDescription:
        "Axion-IA.com accompagne les ESN dans l'adoption des LLM : productivité des développeurs, avant-vente assistée, livraison client accélérée.",
      h2Variants: [
        "Quels processus ESN automatiser avec l'IA en priorité ?",
        "IA et confidentialité client : gouvernance données ESN",
        "ROI de l'IA pour une ESN de 50 à 500 consultants",
      ],
    },
    urlCible: "/fr/secteurs/it-numerique",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "schema.org: ITService + FAQPage",
  },
  {
    keyword: "automatisation développement logiciel IA",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "codage-developpement",
    cible: "pme",
    secteur: "it-numerique",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Automatiser votre cycle de développement logiciel avec l'IA : de l'idée au déploiement",
      metaTitle: "Automatisation développement logiciel IA — Axion-IA.com",
      metaDescription:
        "Tests, documentation, revue de code, génération de fonctionnalités : comment l'IA accélère chaque étape du développement.",
      h2Variants: [
        "IA et génération de code : ce qui marche, ce qui ne marche pas",
        "Tests automatisés avec l'IA : élargir la couverture avec moins d'effort",
        "IA pour la documentation technique : de 0 à 100 % en 1 run",
      ],
    },
    urlCible: "/fr/secteurs/it-numerique",
    canonicalParent: "/fr/secteurs/it-numerique",
    source: "manuel",
  },
  {
    keyword: "formation IA équipe technique",
    intent: "sectoriel",
    kbType: "intervention_module",
    module: "interventions-formations",
    cible: "pme",
    secteur: "it-numerique",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Formation IA pour équipes techniques : passer de l'expérimentation à la production",
      metaTitle: "Formation IA équipe technique IT — Axion-IA.com",
      metaDescription:
        "Formation IA pour développeurs, DevOps et tech leads : API Claude, patterns LLM, sécurité, gouvernance. Présentiel ou remote, 1 à 2 jours.",
      h2Variants: [
        "Programme formation IA développeurs et tech leads",
        "Hands-on : déployer votre premier agent IA en production",
        "Gouvernance IA pour équipes techniques : sécurité et conformité",
      ],
    },
    urlCible: "/fr/interventions-formations/it-numerique",
    canonicalParent: "/fr/interventions-formations",
    source: "manuel",
  },
  {
    keyword: "Claude API intégration ESN",
    intent: "sectoriel",
    kbType: "implementation_playbook",
    module: "codage-developpement",
    cible: "sous-traitant-dev",
    secteur: "it-numerique",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Intégrer l'API Claude dans vos produits ESN : playbook technique complet",
      metaTitle: "Claude API intégration ESN — Axion-IA.com France",
      metaDescription:
        "Playbook d'intégration de l'API Claude Anthropic pour ESN et éditeurs : auth, rate limits, caching, coût maîtrisé, déploiement prod. Par Axion-IA.com.",
      h2Variants: [
        "Architecture recommandée : Claude API + caching + fallback",
        "Gestion des coûts API Claude en production ESN",
        "Sécurité et conformité RGPD lors de l'intégration Claude API",
      ],
    },
    urlCible: "/fr/secteurs/it-numerique",
    canonicalParent: "/fr/secteurs/it-numerique",
    source: "manuel",
    note: "schema.org: TechArticle ; mots secondaires : Anthropic API France, intégrateur Claude",
  },
  {
    keyword: "agence IA IT numérique",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "transversal",
    cible: "pme",
    secteur: "it-numerique",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com, le spécialiste IA du secteur IT et numérique",
      metaTitle: "Agence IA IT numérique France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com, spécialiste IA B2B pour les acteurs de l'IT : ESN, éditeurs, startups. Audit, formation, implémentation et codage sur mesure.",
      h2Variants: [
        "Pourquoi un spécialiste IA de l'IT plutôt qu'un généraliste ?",
        "Nos déploiements IA dans les entreprises IT françaises",
        "Services IA : de l'audit à l'agent IA autonome en production",
      ],
    },
    urlCible: "/fr/secteurs/it-numerique",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
  },
  {
    keyword: "IA pour booster la productivité dev",
    intent: "sectoriel",
    kbType: "industry_use_case",
    module: "interventions-formations",
    cible: "pme",
    secteur: "it-numerique",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Booster la productivité des développeurs avec l'IA",
      metaTitle: "IA productivité développeurs — Axion-IA.com France",
      metaDescription:
        "Revue de code, génération tests, documentation, debugging : 7 façons concrètes d'augmenter la productivité dev avec l'IA. Guide Axion-IA.com 2026.",
      h2Variants: [
        "7 usages IA qui augmentent la productivité des développeurs",
        "Mesurer le gain de productivité dev avec l'IA : méthode",
        "Quels outils IA pour développeurs en 2026 ?",
      ],
    },
    urlCible: "/fr/secteurs/it-numerique",
    canonicalParent: "/fr/secteurs/it-numerique",
    source: "manuel",
  },
  {
    keyword: "cabinet IA spécialiste IT",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "transversal",
    cible: "eti",
    secteur: "it-numerique",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com : le spécialiste IA du secteur IT et des entreprises numériques",
      metaTitle: "Spécialiste IA IT — Axion-IA.com France",
      metaDescription:
        "Axion-IA.com combine expertise IA et profondeur sectorielle IT pour accompagner ESN, éditeurs et startups numériques vers la performance opérationnelle.",
      h2Variants: [
        "Ce qui distingue un spécialiste IA de l'IT d'un généraliste",
        "Notre équipe : ingénieurs IA + experts métier IT",
        "Références et cas clients secteur IT France",
      ],
    },
    urlCible: "/fr/secteurs/it-numerique",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
  },
  {
    keyword: "intégrateur IA solutions numériques",
    intent: "sectoriel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "pme",
    secteur: "it-numerique",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "Intégrateur IA pour solutions numériques : de l'API au produit en production",
      metaTitle: "Intégrateur IA solutions numériques — Axion-IA.com",
      metaDescription:
        "Axion-IA.com intègre les meilleurs LLM (Claude, GPT-4o, Gemini) dans vos produits numériques : architecture, sécurité, coût maîtrisé, déploiement.",
      h2Variants: [
        "Quelle stack LLM choisir pour vos solutions numériques ?",
        "Sécurité et données : intégration IA conforme RGPD",
        "Coût d'intégration IA : forfaits et mode régie",
      ],
    },
    urlCible: "/fr/secteurs/it-numerique",
    canonicalParent: "/fr/secteurs/it-numerique",
    source: "manuel",
  },
  {
    keyword: "IA DevOps automatisation",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "codage-developpement",
    cible: "pme",
    secteur: "it-numerique",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "IA et DevOps : automatiser déploiements, monitoring et incidents avec les LLM",
      metaTitle: "IA DevOps automatisation — Axion-IA.com France",
      metaDescription:
        "Pipelines CI/CD intelligents, détection d'anomalies, runbooks automatiques : comment l'IA transforme le DevOps. Implémentation par Axion-IA.com.",
      h2Variants: [
        "IA pour la détection et résolution automatique d'incidents",
        "Générer et maintenir des runbooks DevOps avec l'IA",
        "IA dans le pipeline CI/CD : tests, sécurité, déploiement",
      ],
    },
    urlCible: "/fr/secteurs/it-numerique",
    canonicalParent: "/fr/secteurs/it-numerique",
    source: "manuel",
  },
  {
    keyword: "IA pour startup numérique France",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "interventions-formations",
    cible: "startup-scaleup",
    secteur: "it-numerique",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "IA pour startups numériques françaises : aller plus vite avec la même équipe",
      metaTitle: "IA pour startup numérique France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com aide les startups tech à intégrer l'IA dans leur produit et leur ops sans recruter de Data Scientists. Impact rapide, budget startup.",
      h2Variants: [
        "3 usages IA immédiats pour une startup numérique",
        "Budget IA startup : combien investir au démarrage ?",
        "IA et time-to-market : accélérer sans sacrifier la qualité",
      ],
    },
    urlCible: "/fr/secteurs/it-numerique",
    canonicalParent: "/fr/secteurs/it-numerique",
    source: "manuel",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// SECTEUR 5 — RH / RECRUTEMENT (10 seeds)
// URL cible : /fr/secteurs/rh-recrutement
// Slug secteur : "conseil-affaires" (RH tertiaire services)
// ─────────────────────────────────────────────────────────────────────────────

const KW_RH: KeywordSeed[] = [
  {
    keyword: "IA pour DRH PME France",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "interventions-formations",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "L'IA pour les DRH de PME : recruter, onboarder et piloter plus vite",
      metaTitle: "IA pour DRH PME France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com accompagne les DRH de PME dans l'IA : tri de CV, onboarding, gestion administrative des ressources humaines.",
      h2Variants: [
        "Quels processus RH automatiser avec l'IA en priorité ?",
        "IA et droit du travail : conformité et risques",
        "DRH de PME : les premiers gains à viser avec l'IA",
      ],
    },
    urlCible: "/fr/secteurs/rh-recrutement",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
  },
  {
    keyword: "automatiser tri CV avec l'IA",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Trier les CV automatiquement avec l'IA : 200 candidatures analysées en 5 min",
      metaTitle: "Automatiser tri CV avec l'IA — Axion-IA.com France",
      metaDescription:
        "Pipeline IA de présélection CV : lecture, scoring, classement, synthèse par candidat. RGPD et non-discrimination by design. Déployé par Axion-IA.com.",
      h2Variants: [
        "Comment l'IA score et classe les CV sans biais",
        "RGPD et non-discrimination : cadre légal du tri IA",
        "Intégration avec votre ATS existant : Workday, Greenhouse, ICIMS",
      ],
    },
    urlCible: "/fr/secteurs/rh-recrutement",
    canonicalParent: "/fr/secteurs/rh-recrutement",
    source: "manuel",
    note: "RGPD mention obligatoire ; schema.org : TechArticle",
  },
  {
    keyword: "formation IA équipe RH",
    intent: "sectoriel",
    kbType: "intervention_module",
    module: "interventions-formations",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Formation IA pour équipes RH : automatiser sans déshumaniser",
      metaTitle: "Formation IA équipe RH PME — Axion-IA.com",
      metaDescription:
        "Formation IA sur mesure pour DRH, RRH et chargés de recrutement : tri CV, onboarding, reporting RH, chatbot interne. Cas pratiques réels.",
      h2Variants: [
        "Programme formation IA RH — 1 jour ou 2 jours selon profil",
        "IA et éthique RH : formation au bon usage des algorithmes",
      ],
    },
    urlCible: "/fr/interventions-formations/rh-recrutement",
    canonicalParent: "/fr/interventions-formations",
    source: "manuel",
  },
  {
    keyword: "IA onboarding salariés",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Automatiser l'onboarding des salariés avec l'IA : parcours personnalisé en 1 clic",
      metaTitle: "IA onboarding salariés PME — Axion-IA.com France",
      metaDescription:
        "Parcours d'intégration automatisé, chatbot RH répondant aux 50 questions fréquentes : l'IA transforme l'onboarding PME.",
      h2Variants: [
        "Chatbot RH onboarding : ce qu'il sait répondre automatiquement",
        "Personnaliser le parcours d'intégration avec l'IA",
        "Mesurer l'efficacité de l'onboarding IA : KPIs RH",
      ],
    },
    urlCible: "/fr/secteurs/rh-recrutement",
    canonicalParent: "/fr/secteurs/rh-recrutement",
    source: "manuel",
  },
  {
    keyword: "agence IA recrutement PME",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "transversal",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Axion-IA.com, le spécialiste IA du recrutement et des RH en PME",
      metaTitle: "Agence IA recrutement PME — Axion-IA.com France",
      metaDescription:
        "Axion-IA.com accompagne les PME dans l'automatisation de leur recrutement et de leur gestion RH grâce à l'IA. Audit, formation, implémentation.",
      h2Variants: [
        "Pourquoi automatiser son recrutement avec l'IA PME ?",
        "Services IA RH pour PME de 10 à 500 salariés",
        "Nos déploiements IA RH en France",
      ],
    },
    urlCible: "/fr/secteurs/rh-recrutement",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
  },
  {
    keyword: "intelligence artificielle gestion RH",
    intent: "sectoriel",
    kbType: "industry_use_case",
    module: "transversal",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "Intelligence artificielle et gestion RH : état de l'art 2026 pour les PME françaises",
      metaTitle: "Intelligence artificielle gestion RH 2026 — Axion-IA.com",
      metaDescription:
        "Panorama complet de l'IA en GRH : recrutement, formation, paie, absentéisme, GPEC. Quels outils, quels risques, quel ROI pour les PME en France ?",
      h2Variants: [
        "Cartographie des solutions IA RH pour PME en 2026",
        "IA et données RH : ce que dit le RGPD",
        "ROI de l'IA en gestion RH en PME",
      ],
    },
    urlCible: "/fr/secteurs/rh-recrutement",
    canonicalParent: "/fr/secteurs/rh-recrutement",
    source: "manuel",
  },
  {
    keyword: "IA pour réduire le temps de recrutement",
    intent: "sectoriel",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Raccourcir votre délai de recrutement avec l'IA : la méthode",
      metaTitle: "Réduire temps de recrutement IA — Axion-IA.com France",
      metaDescription:
        "Présélection, classement des candidatures, planification des entretiens : raccourcir le recrutement, avec une décision humaine.",
      h2Variants: [
        "Les étapes de recrutement les plus chronophages à automatiser",
        "Time-to-hire avec et sans IA : quoi comparer",
        "Calculateur ROI IA recrutement PME",
      ],
    },
    urlCible: "/fr/secteurs/rh-recrutement",
    canonicalParent: "/fr/secteurs/rh-recrutement",
    source: "manuel",
  },
  {
    keyword: "audit IA process RH entreprise",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "audit",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Audit IA des processus RH : cartographier vos gains",
      metaTitle: "Audit IA processus RH entreprise — Axion-IA.com",
      metaDescription:
        "Axion-IA.com audite vos processus RH et identifie les automatisations utiles : recrutement, onboarding, paie, reporting.",
      h2Variants: [
        "Déroulé de l'audit IA des processus RH",
        "Les processus RH les plus automatisables",
        "Rapport d'audit RH IA : ce que vous recevez",
      ],
    },
    urlCible: "/fr/audit/rh-recrutement",
    canonicalParent: "/fr/audit",
    source: "manuel",
  },
  {
    keyword: "chatbot RH IA",
    intent: "sectoriel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Déployer un chatbot RH en PME pour répondre aux questions courantes des salariés",
      metaTitle: "Chatbot RH IA PME — Axion-IA.com France",
      metaDescription:
        "Chatbot RH alimenté par LLM : congés, paie, mutuelle, règlement intérieur. Déployé par Axion-IA.com, RGPD dès la conception.",
      h2Variants: [
        "Ce qu'un chatbot RH IA sait répondre automatiquement",
        "Intégration chatbot RH dans Slack, Teams ou intranet",
        "RGPD et chatbot RH : données personnelles et droits des salariés",
      ],
    },
    urlCible: "/fr/secteurs/rh-recrutement",
    canonicalParent: "/fr/secteurs/rh-recrutement",
    source: "manuel",
  },
  {
    keyword: "combien l'IA économise en temps RH ?",
    intent: "sectoriel",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "pme",
    secteur: "conseil-affaires",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Combien de temps l'IA fait-elle économiser à votre équipe RH ? Chiffres réels",
      metaTitle: "Temps économisé IA équipe RH — Axion-IA.com France",
      metaDescription:
        "Ce que l'IA peut faire gagner à une équipe RH : méthode de calcul et simulateur par Axion-IA.com.",
      h2Variants: [
        "Heures RH économisées selon la taille d'entreprise : comment estimer",
        "Quelles tâches RH consomment le plus de temps et s'automatisent le mieux",
        "Simulateur ROI IA RH — estimez vos gains",
      ],
    },
    urlCible: "/fr/secteurs/rh-recrutement",
    canonicalParent: "/fr/secteurs/rh-recrutement",
    source: "manuel",
    note: "AEO fort ; schema.org FAQPage",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// SECTEUR 6 — COMMERCE / RETAIL (10 seeds)
// URL cible : /fr/secteurs/commerce-retail
// Slug secteur canonique : "retail-e-commerce"
// ─────────────────────────────────────────────────────────────────────────────

const KW_COMMERCE: KeywordSeed[] = [
  {
    keyword: "IA pour e-commerce PME France",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "interventions-formations",
    cible: "pme",
    secteur: "retail-e-commerce",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "L'IA pour les e-commerçants PME : automatiser les ventes sans recruter",
      metaTitle: "IA pour e-commerce PME France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com accompagne les PME e-commerce dans l'IA : fiches produit, service client, recommandations, abandon de panier.",
      h2Variants: [
        "Quels processus e-commerce automatiser avec l'IA en priorité ?",
        "IA et conversion : comment augmenter le taux de conversion avec l'IA",
        "E-commerce en PME : les résultats à viser",
      ],
    },
    urlCible: "/fr/secteurs/commerce-retail",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
  },
  {
    keyword: "automatiser service client IA retail",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "retail-e-commerce",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Automatiser votre service client retail avec l'IA pour les demandes courantes",
      metaTitle: "Automatiser service client IA retail — Axion-IA.com",
      metaDescription:
        "Chatbot, traitement des retours, réponses aux avis : comment l'IA prend en charge les demandes courantes du commerce.",
      h2Variants: [
        "Quels tickets service client automatiser avec l'IA ?",
        "Escalade intelligente : quand l'IA passe la main à un humain",
        "Mesurer la satisfaction client avec un service client IA",
      ],
    },
    urlCible: "/fr/secteurs/commerce-retail",
    canonicalParent: "/fr/secteurs/commerce-retail",
    source: "manuel",
  },
  {
    keyword: "chatbot commercial IA PME",
    intent: "sectoriel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "pme",
    secteur: "retail-e-commerce",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Déployer un chatbot commercial en PME : qualifier les contacts à toute heure",
      metaTitle: "Chatbot commercial IA PME — Axion-IA.com France",
      metaDescription:
        "Chatbot commercial : qualification des contacts, réponse aux devis, relance de panier, recommandation. Déployé par Axion-IA.com.",
      h2Variants: [
        "Ce qu'un chatbot commercial IA PME peut faire automatiquement",
        "Intégration chatbot IA avec votre CRM et e-commerce",
        "RGPD et chatbot commercial : consentement et données clients",
      ],
    },
    urlCible: "/fr/secteurs/commerce-retail",
    canonicalParent: "/fr/secteurs/commerce-retail",
    source: "manuel",
  },
  {
    keyword: "agence IA commerce distribution",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "transversal",
    cible: "pme",
    secteur: "retail-e-commerce",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "Axion-IA.com, le spécialiste IA du commerce et de la distribution",
      metaTitle: "Agence IA commerce distribution France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com, spécialiste IA pour le commerce et la distribution : audit, formation, implémentation, chatbot commercial.",
      h2Variants: [
        "Nos déploiements IA dans le secteur commerce distribution",
        "Services IA retail : de l'audit au chatbot commercial en production",
        "Pourquoi choisir un spécialiste IA du commerce ?",
      ],
    },
    urlCible: "/fr/secteurs/commerce-retail",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
  },
  {
    keyword: "IA pour améliorer les ventes PME",
    intent: "sectoriel",
    kbType: "industry_use_case",
    module: "implementation",
    cible: "pme",
    secteur: "retail-e-commerce",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Comment l'IA améliore les ventes en PME : 6 leviers concrets",
      metaTitle: "IA pour améliorer les ventes PME — Axion-IA.com",
      metaDescription:
        "Recommandations personnalisées, upsell automatique, relance panier, fiches produits optimisées : 6 façons dont l'IA augmente le CA PME.",
      h2Variants: [
        "Recommandations produit par IA : viser un panier moyen plus élevé",
        "Relance de panier abandonné par IA : récupérer des ventes",
        "Fiches produits générées par IA : SEO et conversion optimisés",
      ],
    },
    urlCible: "/fr/secteurs/commerce-retail",
    canonicalParent: "/fr/secteurs/commerce-retail",
    source: "manuel",
  },
  {
    keyword: "intelligence artificielle commerce de détail",
    intent: "sectoriel",
    kbType: "industry_use_case",
    module: "transversal",
    cible: "pme",
    secteur: "retail-e-commerce",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "Intelligence artificielle et commerce de détail : guide complet 2026",
      metaTitle: "Intelligence artificielle commerce de détail 2026",
      metaDescription:
        "Panorama de l'IA dans le retail français : state of the art, cas d'usage, ROI, risques et acteurs. Par Axion-IA.com, spécialiste IA B2B France.",
      h2Variants: [
        "Maturité de l'IA dans le commerce de détail français en 2026",
        "Quels retailers français utilisent déjà l'IA ?",
        "IA et expérience client omnicanal",
      ],
    },
    urlCible: "/fr/secteurs/commerce-retail",
    canonicalParent: "/fr/secteurs/commerce-retail",
    source: "manuel",
  },
  {
    keyword: "formation IA équipe commerciale",
    intent: "sectoriel",
    kbType: "intervention_module",
    module: "interventions-formations",
    cible: "pme",
    secteur: "retail-e-commerce",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Formation IA pour équipes commerciales : prospecter, qualifier et closer avec l'IA",
      metaTitle: "Formation IA équipe commerciale PME — Axion-IA.com",
      metaDescription:
        "Formation IA sur mesure pour commerciaux et responsables vente : prompting, CRM enrichi par IA, rédaction devis, suivi clients automatisé.",
      h2Variants: [
        "Programme formation IA équipe commerciale — contenu et durée",
        "IA pour la prospection BtoB : scraping, enrichissement, séquences",
        "Exercices pratiques : vos propres outils commerciaux en cas d'usage",
      ],
    },
    urlCible: "/fr/interventions-formations/commerce-retail",
    canonicalParent: "/fr/interventions-formations",
    source: "manuel",
  },
  {
    keyword: "IA fidélisation client retail",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "retail-e-commerce",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Fidéliser vos clients retail avec l'IA : personnalisation à grande échelle",
      metaTitle: "IA fidélisation client retail PME — Axion-IA.com",
      metaDescription:
        "Segmentation IA, emails personnalisés, offres dynamiques, détection churn : comment l'IA améliore la fidélisation client retail PME.",
      h2Variants: [
        "Segmentation client par IA : au-delà du RFM classique",
        "Emails de fidélisation personnalisés générés par IA",
        "Détection précoce du churn avec l'IA : agir avant la perte",
      ],
    },
    urlCible: "/fr/secteurs/commerce-retail",
    canonicalParent: "/fr/secteurs/commerce-retail",
    source: "manuel",
  },
  {
    keyword: "automatiser les commandes IA PME",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "retail-e-commerce",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Automatiser la gestion des commandes avec l'IA : zéro erreur, livraison accélérée",
      metaTitle: "Automatiser commandes IA PME retail — Axion-IA.com",
      metaDescription:
        "Confirmation automatique, gestion stocks, alertes rupture, tracking livraison : pipeline IA de gestion des commandes clé en main pour PME retail.",
      h2Variants: [
        "Pipeline commande-to-livraison automatisé par l'IA",
        "IA et gestion des stocks : anticipation ruptures et réassorts",
        "Intégration IA avec Shopify, WooCommerce et ERP PME",
      ],
    },
    urlCible: "/fr/secteurs/commerce-retail",
    canonicalParent: "/fr/secteurs/commerce-retail",
    source: "manuel",
  },
  {
    keyword: "ROI IA pour commerces de détail",
    intent: "sectoriel",
    kbType: "roi_calculator_template",
    module: "audit",
    cible: "pme",
    secteur: "retail-e-commerce",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "ROI de l'IA pour les commerces de détail : méthode et simulateur",
      metaTitle: "ROI IA commerces de détail — Axion-IA.com France",
      metaDescription:
        "Calculez le retour sur investissement de l'IA pour votre commerce de détail. Données réelles issues de déploiements Axion-IA.com en France 2025-2026.",
      h2Variants: [
        "Modèle de calcul ROI IA pour commerces de détail",
        "ROI de l'IA dans le commerce : en ligne et en magasin",
        "Délai moyen de retour sur investissement IA retail PME",
      ],
    },
    urlCible: "/fr/secteurs/commerce-retail",
    canonicalParent: "/fr/secteurs/commerce-retail",
    source: "manuel",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// SECTEUR 7 — SANTÉ / MÉDICAL (5 seeds)
// URL cible : /fr/secteurs/sante-medical
// Slug secteur canonique : "sante-biotech"
// ─────────────────────────────────────────────────────────────────────────────

const KW_SANTE: KeywordSeed[] = [
  {
    keyword: "IA pour clinique médicale France",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "interventions-formations",
    cible: "pme",
    secteur: "sante-biotech",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "L'IA dans les cliniques médicales françaises : administratif automatisé, médecins focalisés",
      metaTitle: "IA pour clinique médicale France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com accompagne les cliniques et centres de santé dans l'IA : secrétariat médical, dossiers patients, rappels automatiques. RGPD et HDS.",
      h2Variants: [
        "Quels processus médicaux automatiser avec l'IA en conformité HDS ?",
        "IA et secret médical : architecture sécurisée HDS",
        "Cliniques : adopter l'IA administrative",
      ],
    },
    urlCible: "/fr/secteurs/sante-medical",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "HDS obligatoire ; conformité RGPD santé mention critique",
  },
  {
    keyword: "automatisation administrative médecin cabinet",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "tpe",
    secteur: "sante-biotech",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Automatiser l'administratif du cabinet médical avec l'IA : agenda, relances, courriers",
      metaTitle: "Automatisation administrative médecin spécialiste IA",
      metaDescription:
        "L'IA prend en charge la gestion de l'agenda, les rappels patients, les lettres aux confrères et la documentation. Cabinet médical libéré de l'admin.",
      h2Variants: [
        "Automatiser les rappels de rendez-vous médicaux avec l'IA",
        "Génération de courriers médicaux avec l'IA : conformité et relecture",
        "Intégration IA avec Doctolib, Mediboard et logiciels métier",
      ],
    },
    urlCible: "/fr/secteurs/sante-medical",
    canonicalParent: "/fr/secteurs/sante-medical",
    source: "manuel",
  },
  {
    keyword: "IA pour secrétariat médical",
    intent: "sectoriel",
    kbType: "implementation_playbook",
    module: "implementation",
    cible: "tpe",
    secteur: "sante-biotech",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "IA pour secrétariat médical : alléger les appels et les tâches administratives",
      metaTitle: "IA pour secrétariat médical — Axion-IA.com France",
      metaDescription:
        "Assistante IA médicale : réponse appels entrants, prise RDV, rappels patients, courriers. Solution clé en main by Axion-IA.com, conforme HDS.",
      h2Variants: [
        "Ce qu'une IA de secrétariat médical peut gérer automatiquement",
        "Intégration avec l'agenda médical et le logiciel de cabinet",
        "RGPD et données de santé : comment travailler en conformité",
      ],
    },
    urlCible: "/fr/secteurs/sante-medical",
    canonicalParent: "/fr/secteurs/sante-medical",
    source: "manuel",
  },
  {
    keyword: "intelligence artificielle santé PME France",
    intent: "sectoriel",
    kbType: "industry_use_case",
    module: "transversal",
    cible: "pme",
    secteur: "sante-biotech",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "Intelligence artificielle et santé PME en France : guide 2026 et cadre réglementaire",
      metaTitle: "Intelligence artificielle santé PME France 2026",
      metaDescription:
        "État de l'art de l'IA pour les acteurs de santé PME en France : usages, conformité HDS et RGPD, acteurs, ROI. Guide complet Axion-IA.com.",
      h2Variants: [
        "Quels usages IA en santé sont autorisés et matures en 2026 ?",
        "Hébergement données santé HDS : obligations et solutions",
        "ROI de l'IA administrative pour les structures de santé PME",
      ],
    },
    urlCible: "/fr/secteurs/sante-medical",
    canonicalParent: "/fr/secteurs/sante-medical",
    source: "manuel",
  },
  {
    keyword: "formation IA équipe médicale",
    intent: "sectoriel",
    kbType: "intervention_module",
    module: "interventions-formations",
    cible: "pme",
    secteur: "sante-biotech",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Formation IA pour équipes médicales : usages administratifs et aide à la décision",
      metaTitle: "Formation IA équipe médicale — Axion-IA.com France",
      metaDescription:
        "Formation IA sur mesure pour médecins, secrétaires médicales et cadres de santé. Focus administratif et conformité HDS/RGPD.",
      h2Variants: [
        "Programme formation IA équipe médicale — contenu et durée",
        "Ce que l'IA peut faire (et ne peut pas faire) en médecine",
      ],
    },
    urlCible: "/fr/interventions-formations/sante-medical",
    canonicalParent: "/fr/interventions-formations",
    source: "manuel",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// SECTEUR 8 — AGROALIMENTAIRE / AGRICULTURE (5 seeds)
// URL cible : /fr/secteurs/agroalimentaire
// Slug secteur canonique : "agroalimentaire-igp"
// ─────────────────────────────────────────────────────────────────────────────

const KW_AGRO: KeywordSeed[] = [
  {
    keyword: "IA pour agroalimentaire France",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "interventions-formations",
    cible: "pme",
    secteur: "agroalimentaire-igp",
    priorite: 2,
    niveau: 2,
    injection: {
      h1: "L'IA dans l'industrie agroalimentaire française : traçabilité, qualité, productivité",
      metaTitle: "IA pour agroalimentaire France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com déploie l'IA dans l'agroalimentaire : traçabilité, contrôle qualité automatisé, documentation réglementaire.",
      h2Variants: [
        "Quels processus agroalimentaires automatiser avec l'IA ?",
        "IA et normes agroalimentaires : HACCP, IFS, BRC automatisés",
        "Cas d'usage IA industrie agroalimentaire PME France",
      ],
    },
    urlCible: "/fr/secteurs/agroalimentaire",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
    note: "schema.org: FoodEstablishment (extension) ; mots secondaires : IA agroalimentaire PME, LLM industrie alimentaire",
  },
  {
    keyword: "automatisation traçabilité IA agroalimentaire",
    intent: "sectoriel",
    kbType: "automation_recipe",
    module: "implementation",
    cible: "pme",
    secteur: "agroalimentaire-igp",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Automatiser la traçabilité agroalimentaire avec l'IA : conformité totale, 0 saisie manuelle",
      metaTitle: "Automatisation traçabilité IA agroalimentaire — Axion-IA.com",
      metaDescription:
        "Pipeline IA de traçabilité agroalimentaire : lecture étiquettes, enregistrement lot, alertes non-conformité, génération documents réglementaires.",
      h2Variants: [
        "Comment l'IA lit et enregistre les données de traçabilité automatiquement",
        "Alertes qualité IA : détecter une non-conformité avant le contrôle",
        "Intégration traçabilité IA avec vos ERP agroalimentaires",
      ],
    },
    urlCible: "/fr/secteurs/agroalimentaire",
    canonicalParent: "/fr/secteurs/agroalimentaire",
    source: "manuel",
  },
  {
    keyword: "formation IA industrie agroalimentaire",
    intent: "sectoriel",
    kbType: "intervention_module",
    module: "interventions-formations",
    cible: "pme",
    secteur: "agroalimentaire-igp",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Formation IA pour l'industrie agroalimentaire : opérateurs, responsables qualité et direction",
      metaTitle: "Formation IA industrie agroalimentaire — Axion-IA.com France",
      metaDescription:
        "Formation IA sur mesure pour les acteurs agroalimentaires : traçabilité, qualité, commercial, admin. Présentiel en usine, cas métier réels.",
      h2Variants: [
        "Programme formation IA agroalimentaire — niveaux et durées",
        "IA et HACCP : comment l'IA accélère la mise en conformité",
      ],
    },
    urlCible: "/fr/interventions-formations/agroalimentaire",
    canonicalParent: "/fr/interventions-formations",
    source: "manuel",
  },
  {
    keyword: "intelligence artificielle filière agricole",
    intent: "sectoriel",
    kbType: "industry_use_case",
    module: "transversal",
    cible: "pme",
    secteur: "agriculture-elevage",
    priorite: 3,
    niveau: 3,
    injection: {
      h1: "Intelligence artificielle et filières agricoles françaises : état de l'art 2026",
      metaTitle: "Intelligence artificielle filière agricole 2026",
      metaDescription:
        "Comment l'IA transforme les coopératives, exploitations et filières agricoles françaises. Usages concrets, acteurs, ROI. Guide Axion-IA.com.",
      h2Variants: [
        "IA et agriculture de précision : quels usages pour les filières ?",
        "Coopératives agricoles et IA : exemples français 2026",
        "IA et PAC : automatiser les déclarations et aides agricoles",
      ],
    },
    urlCible: "/fr/secteurs/agroalimentaire",
    canonicalParent: "/fr/secteurs/agroalimentaire",
    source: "manuel",
  },
  {
    keyword: "agence IA agroalimentaire PME",
    intent: "sectoriel",
    kbType: "secteur_brief",
    module: "transversal",
    cible: "pme",
    secteur: "agroalimentaire-igp",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Axion-IA.com, le spécialiste IA du secteur agroalimentaire",
      metaTitle: "Agence IA agroalimentaire PME — Axion-IA.com France",
      metaDescription:
        "Axion-IA.com accompagne les PME agroalimentaires dans l'IA : audit, formation, mise en place de la traçabilité et de la qualité.",
      h2Variants: [
        "Nos déploiements IA dans l'industrie agroalimentaire française",
        "Services IA pour PME agroalimentaires de 20 à 500 salariés",
        "Pourquoi un spécialiste IA de l'agroalimentaire fait la différence",
      ],
    },
    urlCible: "/fr/secteurs/agroalimentaire",
    canonicalParent: "/fr/secteurs",
    source: "manuel",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// COACHING 1-TO-1 (10 seeds)
// URL cible : /fr/coaching-1-to-1 | /fr/coaching-1-to-1/dirigeants
// module="coaching-1-to-1", intent="sectoriel" (profil cible dirigeant)
// ─────────────────────────────────────────────────────────────────────────────

export const KW_COACHING_G6: KeywordSeed[] = [
  {
    keyword: "coaching IA dirigeant PME France",
    intent: "sectoriel",
    kbType: "metier_brief",
    module: "coaching-1-to-1",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Coaching IA pour dirigeant de PME : maîtriser l'IA en 4 séances individuelles",
      metaTitle: "Coaching IA dirigeant PME France — Axion-IA.com",
      metaDescription:
        "Coaching IA 1-to-1 pour dirigeants de PME : comprendre, choisir et déployer l'IA. 4 séances personnalisées avec un expert Axion-IA.com.",
      h2Variants: [
        "Programme coaching IA dirigeant PME — 4 séances clés",
        "Ce qu'un dirigeant apprend en coaching IA individuel",
        "Résultats : ce que nos dirigeants coachés accomplissent en 30 jours",
      ],
    },
    urlCible: "/fr/coaching-1-to-1/dirigeants",
    canonicalParent: "/fr/coaching-1-to-1",
    source: "manuel",
    note: "schema.org: EducationEvent + Person (coach) ; mots secondaires : accompagnement IA dirigeant, coach IA PME",
  },
  {
    keyword: "coaching individuel IA CEO PME",
    intent: "sectoriel",
    kbType: "metier_brief",
    module: "coaching-1-to-1",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Coaching IA individuel pour dirigeant de PME : de la découverte à la stratégie",
      metaTitle: "Coaching individuel IA CEO PME — Axion-IA.com",
      metaDescription:
        "Coaching 1-to-1 exclusif pour CEO de PME : stratégie IA, cas d'usage prioritaires, pilotage équipe. Séances hebdomadaires avec un expert Axion-IA.com.",
      h2Variants: [
        "Profil idéal : quel CEO tire le plus du coaching IA individuel ?",
        "Séances de coaching IA CEO : format et contenu",
        "ROI du coaching IA pour dirigeant : quoi mesurer",
      ],
    },
    urlCible: "/fr/coaching-1-to-1/dirigeants",
    canonicalParent: "/fr/coaching-1-to-1",
    source: "manuel",
  },
  {
    keyword: "accompagnement IA dirigeant 1 pour 1",
    intent: "sectoriel",
    kbType: "metier_brief",
    module: "coaching-1-to-1",
    cible: "pme",
    priorite: 1,
    niveau: 3,
    injection: {
      h1: "Accompagnement IA 1 pour 1 pour dirigeants : votre expert IA dédié, votre agenda",
      metaTitle: "Accompagnement IA dirigeant 1 pour 1 — Axion-IA.com",
      metaDescription:
        "Un expert IA Axion-IA.com dédié uniquement à vous : sessions à la demande, coaching régulier sur devis. Formule 1-to-1 premium pour dirigeants.",
      h2Variants: [
        "En quoi l'accompagnement IA 1 pour 1 diffère d'une formation",
        "Votre expert IA dédié : profil et méthode de travail",
        "Formules et tarifs accompagnement IA dirigeant 1-to-1",
      ],
    },
    urlCible: "/fr/coaching-1-to-1/dirigeants",
    canonicalParent: "/fr/coaching-1-to-1",
    source: "manuel",
  },
  {
    keyword: "formation personnalisée IA dirigeant",
    intent: "sectoriel",
    kbType: "intervention_module",
    module: "coaching-1-to-1",
    cible: "eti",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Formation personnalisée IA pour dirigeant : sur mesure, sans parcours standard",
      metaTitle: "Formation personnalisée IA dirigeant — Axion-IA.com",
      metaDescription:
        "Formation IA sur mesure pour dirigeants : contenu adapté à votre secteur, vos enjeux et votre niveau. Par Axion-IA.com, spécialiste IA B2B France.",
      h2Variants: [
        "Comment personnaliser une formation IA pour un dirigeant ?",
        "Différence entre formation catalogue et formation IA sur mesure",
        "Exemples de contenus formation IA dirigeant par secteur",
      ],
    },
    urlCible: "/fr/coaching-1-to-1/dirigeants",
    canonicalParent: "/fr/coaching-1-to-1",
    source: "manuel",
  },
  {
    keyword: "coach IA dirigeant d'entreprise France",
    intent: "sectoriel",
    kbType: "metier_brief",
    module: "coaching-1-to-1",
    cible: "pme",
    priorite: 1,
    niveau: 2,
    injection: {
      h1: "Votre coach IA : un expert Axion-IA.com dédié à votre transformation digitale",
      metaTitle: "Coach IA dirigeant d'entreprise France — Axion-IA.com",
      metaDescription:
        "Axion-IA.com met à votre disposition un coach IA expert pour vous guider dans l'adoption de l'IA : stratégie, cas d'usage, déploiement, mesure ROI.",
      h2Variants: [
        "Profil de votre coach IA Axion-IA.com : expertise et méthode",
        "Comment se déroule une séance de coaching IA dirigeant ?",
        "Coach IA vs consultant IA : quelle différence pour un dirigeant ?",
      ],
    },
    urlCible: "/fr/coaching-1-to-1",
    canonicalParent: "/fr/coaching-1-to-1",
    source: "manuel",
    note: "schema.org: Person (expert coach) + Service ; positionnement personnel fort",
  },
  {
    keyword: "comment un dirigeant de PME apprend l'IA ?",
    intent: "sectoriel",
    kbType: "faq",
    module: "coaching-1-to-1",
    cible: "pme",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Comment un dirigeant de PME apprend-il vraiment l'IA ? 4 chemins comparés",
      metaTitle: "Comment un dirigeant PME apprend l'IA ? — Axion-IA.com",
      metaDescription:
        "Formation collective, MOOC, coaching 1-to-1, consultant : comparatif des 4 façons d'apprendre l'IA pour un dirigeant de PME. Guide Axion-IA.com.",
      h2Variants: [
        "MOOC IA vs coaching IA dirigeant : ce que vous apprenez vraiment",
        "Le coaching 1-to-1 : le format le plus adapté aux dirigeants de PME",
        "Combien de temps faut-il pour qu'un dirigeant maîtrise l'IA ?",
      ],
    },
    urlCible: "/fr/coaching-1-to-1/dirigeants",
    canonicalParent: "/fr/coaching-1-to-1",
    source: "manuel",
    note: "AEO fort ; schema.org FAQPage",
  },
  {
    keyword: "accompagnement IA 1-to-1 résultats",
    intent: "sectoriel",
    kbType: "case_study",
    module: "coaching-1-to-1",
    cible: "pme",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Accompagnement IA 1-to-1 : résultats réels de nos dirigeants coachés",
      metaTitle: "Accompagnement IA 1-to-1 résultats — Axion-IA.com France",
      metaDescription:
        "Découvrez les résultats concrets obtenus par les dirigeants coachés par Axion-IA.com en 1-to-1 : projets IA lancés, heures économisées, CA impacté.",
      h2Variants: [
        "Dirigeants de PME et coaching IA 1-to-1 : cas d'usage",
        "Faire le bilan après un parcours de coaching IA",
      ],
    },
    urlCible: "/fr/coaching-1-to-1/dirigeants",
    canonicalParent: "/fr/coaching-1-to-1",
    source: "manuel",
  },
  {
    keyword: "coaching IA ETI directeur général",
    intent: "sectoriel",
    kbType: "metier_brief",
    module: "coaching-1-to-1",
    cible: "eti",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Coaching IA pour directeur général d'ETI : piloter la transformation IA à l'échelle",
      metaTitle: "Coaching IA ETI directeur général — Axion-IA.com",
      metaDescription:
        "Coaching IA 1-to-1 pour DG d'ETI : gouvernance IA, sélection prestataires, pilotage DSI, communication COMEX. Accompagnement Axion-IA.com niveau exécutif.",
      h2Variants: [
        "Enjeux IA spécifiques aux directeurs généraux d'ETI",
        "Comment piloter la transformation IA d'une ETI depuis la direction ?",
        "Coaching IA DG ETI : format, fréquence et livrables",
      ],
    },
    urlCible: "/fr/coaching-1-to-1/dirigeants",
    canonicalParent: "/fr/coaching-1-to-1",
    source: "manuel",
  },
  {
    keyword: "séance coaching IA dirigeant tarif",
    intent: "sectoriel",
    kbType: "faq",
    module: "coaching-1-to-1",
    cible: "pme",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Combien coûte une séance de coaching IA pour dirigeant ? Tarifs Axion-IA.com 2026",
      metaTitle: "Séance coaching IA dirigeant tarif — Axion-IA.com France",
      metaDescription:
        "Coaching IA 1-to-1 pour dirigeants par Axion-IA.com : séance unique, forfait 4 séances ou coaching régulier sur devis. Demandez un devis.",
      h2Variants: [
        "Formules et tarifs coaching IA dirigeant Axion-IA.com",
        "Séance découverte coaching IA dirigeant : ce qui est inclus",
        "ROI d'une séance de coaching IA : qu'est-ce que ça rapporte concrètement ?",
      ],
    },
    urlCible: "/fr/coaching-1-to-1",
    canonicalParent: "/fr/coaching-1-to-1",
    source: "manuel",
    note: "intent transactionnel / AEO ; schema.org PriceSpecification + FAQPage",
  },
  {
    keyword: "coach IA opérationnel France",
    intent: "sectoriel",
    kbType: "metier_brief",
    module: "coaching-1-to-1",
    cible: "pme",
    priorite: 2,
    niveau: 3,
    injection: {
      h1: "Coach IA opérationnel en France : concret, mesurable, sans jargon inutile",
      metaTitle: "Coach IA opérationnel France — Axion-IA.com",
      metaDescription:
        "Le coaching IA Axion-IA.com est opérationnel : chaque séance produit un livrable actionnable. Pas de slides, pas de théorie creuse — des résultats terrain.",
      h2Variants: [
        "Ce qui distingue un coaching IA opérationnel d'une conférence",
        "Livrables de chaque séance coaching IA opérationnel",
        "Coach IA opérationnel vs consultant IA stratégique : quand choisir quoi ?",
      ],
    },
    urlCible: "/fr/coaching-1-to-1",
    canonicalParent: "/fr/coaching-1-to-1",
    source: "manuel",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// EXPORT PRINCIPAL — KW_SECTORIELS_G6
// ─────────────────────────────────────────────────────────────────────────────

export const KW_SECTORIELS_G6: KeywordSeed[] = [
  ...KW_JURIDIQUE,
  ...KW_COMPTABILITE,
  ...KW_BTP,
  ...KW_IT,
  ...KW_RH,
  ...KW_COMMERCE,
  ...KW_SANTE,
  ...KW_AGRO,
];
