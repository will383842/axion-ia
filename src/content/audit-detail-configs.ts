// Configs SSOT des pages détail Audit — Sprint 14.10.8 (Will 2026-05-12).
//
// Pattern miroir d'`intervention-detail-configs.ts`. Le template
// `AuditDetailPage` consomme ces configs pour rendre les 4 pages tier (flash,
// cible, strategique-pme) de manière harmonisée.
//
// Enrichissement restitution de valeur (2026-08-15) — l'audit est une
// prestation de CONSEIL, hors champ du Référentiel National Qualité : la valeur
// s'exprime en LIVRABLES (quoi, sous quelle forme, sous quel délai) et en
// DÉCISIONS rendues possibles, jamais en acquis pédagogiques. Registre imposé :
// « estimation », « ordre de grandeur », « gains attendus » — aucune promesse
// de résultat chiffré (obligation de moyens, cf. CGV). Les 4 tiers portent
// désormais tous `deliverables` / `forWhomFr` / `heroMetaFr` : ne jamais
// renseigner ces champs pour un seul tier, le rendu deviendrait incohérent.

import {
  Compass,
  Sparkles,
  Target,
  Eye,
  Lightbulb,
  TrendingUp,
  ShieldCheck,
  Workflow,
  Inbox,
  Network,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AuditTier } from "./audit-taxonomy";
import type { InterventionSlug } from "@/lib/intervention-type";
import {
  formatSubTierPrice,
  AUDIT_FLASH_SUB_TIERS,
  AUDIT_CIBLE_SUB_TIERS,
  AUDIT_STRATEGIQUE_PME_SUB_TIERS,
  type PricingSubTier,
} from "./pricing";

// Lookup type-safe d'un sous-tier par id — throw si introuvable (erreur de
// migration des ids → casse tôt). `getTierById` de pricing.ts cible
// `PricingTier`, pas `PricingSubTier` (descriptionFr/En requis), d'où ce helper
// local dédié aux AUDIT_*_SUB_TIERS.
const subTierOf = (tiers: ReadonlyArray<PricingSubTier>, id: string): PricingSubTier => {
  const tier = tiers.find((t) => t.id === id);
  if (!tier) {
    throw new Error(`[audit-detail-configs] sous-tier introuvable : "${id}"`);
  }
  return tier;
};

// Sous-tiers complets (et non juste leur montant) : les cartes doivent lire
// `isFromPrice` en SSOT. Will 2026-07-17 — « de partout à partir de » : AUCUN
// prix d'audit ne s'affiche en ferme, d'où `formatSubTierPrice` partout.
// Toute modification de tarif se fait dans pricing.ts — ces constantes suivent.
const SUB_FLASH_ONSITE = subTierOf(AUDIT_FLASH_SUB_TIERS, "audit-flash-onsite");
const SUB_CIBLE_SOLO = subTierOf(AUDIT_CIBLE_SUB_TIERS, "audit-cible-solo");
const SUB_CIBLE_STANDARD = subTierOf(AUDIT_CIBLE_SUB_TIERS, "audit-cible-standard");
const SUB_CIBLE_AVANCE = subTierOf(AUDIT_CIBLE_SUB_TIERS, "audit-cible-avance");
const SUB_PME_20_50 = subTierOf(AUDIT_STRATEGIQUE_PME_SUB_TIERS, "audit-strategique-pme-20-50");
const SUB_PME_50_250 = subTierOf(AUDIT_STRATEGIQUE_PME_SUB_TIERS, "audit-strategique-pme-50-250");

// Aucun montant dans la prose (R5a, décision n°7) : les audits sont sur devis.

export interface AuditBenefit {
  icon: LucideIcon;
  titleFr: string;
  titleEn: string;
  bodyFr: string;
  bodyEn: string;
}

export interface AuditScheduleItem {
  time: string;
  titleFr: string;
  titleEn: string;
  descriptionFr?: string;
  descriptionEn?: string;
}

export interface AuditFaq {
  qFr: string;
  qEn: string;
  aFr: string;
  aEn: string;
}

export interface AuditSubTierCard {
  /** ID PricingSubTier (cf. pricing.ts AUDIT_*_SUB_TIERS). */
  subTierId: string;
  labelFr: string;
  labelEn: string;
  rangeFr: string;
  rangeEn: string;
  priceLabelFr: string;
  priceLabelEn: string;
  /** Description courte (1-2 phrases) — pourquoi ce sous-tier. */
  bodyFr: string;
  bodyEn: string;
  /** CTA : "calendar" (réservation directe) | "contact" (devis) | "quote" (sur devis). */
  ctaType: "calendar" | "contact" | "quote";
  /** Pour ctaType=contact : query objet à pré-remplir. */
  contactObject?: string;
  /** Pour ctaType=calendar : pré-fill intervention slug du calendrier. */
  /** Slug InterventionSlug typé — empêche les typos à la compilation. */
  calendarSlug?: InterventionSlug;
  /** Mise en avant visuelle (1 par tier). */
  isFeatured?: boolean;
}

export interface AuditDetailConfig {
  tier: AuditTier;
  titleFr: string;
  titleEn: string;
  titleEmFr: string;
  titleEmEn: string;
  /** Promesse hero. */
  promiseFr: string;
  promiseEn: string;
  /** SEO méta V3-V5a : méta-description FR propre (sinon `promiseFr`). */
  metaDescriptionFr?: string;
  /** SEO méta V3-V5a : 1er paragraphe FR sous le H1 (sinon `promiseFr`). */
  reponseDirecteFr?: string;
  /** SEO méta V3-V5a : H1 FR (sinon `titleFr` + `titleEmFr`) ; `titleFr` reste le nom court du fil d'Ariane. */
  h1Fr?: string;
  h1EmFr?: string;
  chipsFr: ReadonlyArray<string>;
  chipsEn: ReadonlyArray<string>;
  benefits: ReadonlyArray<AuditBenefit>;
  /** Programme type d'une journée (Flash 9h-17h) ou d'une mission (Cible/PME/ETI). */
  schedule: ReadonlyArray<AuditScheduleItem>;
  scheduleEyebrowFr: string;
  scheduleEyebrowEn: string;
  scheduleDescriptionFr: string;
  scheduleDescriptionEn: string;
  /** Sous-tiers cliquables (cartes prix). */
  subTiers: ReadonlyArray<AuditSubTierCard>;
  faq: ReadonlyArray<AuditFaq>;
  /** Texte du CTA hero principal. */
  ctaPrimaryLabelFr: string;
  ctaPrimaryLabelEn: string;

  // ── Refonte 2026-05-31 (Will) — champs optionnels additifs pour la page
  //    détail « à la perfection » (hero visuel, déroulé heure par heure,
  //    livrables, à qui ça s'adresse). Si absents, le template retombe sur le
  //    rendu historique (zéro casse sur les tiers non encore enrichis).

  /** Image hero (bannière paysage de la banque public/images ou /illustrations). */
  heroImage?: { src: string; altFr: string; altEn: string };
  /** Phrase de réassurance sous le hero (durée · lieu · livrable). */
  heroMetaFr?: string;
  heroMetaEn?: string;
  /** Livrables concrets repartis à l'issue de l'audit. */
  deliverables?: ReadonlyArray<{
    titleFr: string;
    titleEn: string;
    descFr: string;
    descEn: string;
  }>;
  /** « Pour qui » — 3 profils que ce tier sert le mieux. */
  forWhomFr?: ReadonlyArray<string>;
  forWhomEn?: ReadonlyArray<string>;

  // ── Refonte 2026-07-07 (Will) — alignement sur le template FormationDetailPage
  //    (héro + carte infos-clés, PAS de timeline horaire). `infoCard` alimente
  //    à la fois la carte sticky du héro et la section Modalités. Valeurs
  //    dérivées du contenu existant (aucune fabrication).
  infoCard: {
    /** Sous-titre sous le prix (périmètre couvert). */
    scopeFr: string;
    scopeEn: string;
    durationFr: string;
    durationEn: string;
    formatFr: string;
    formatEn: string;
    audienceFr: string;
    audienceEn: string;
    deliverableFr: string;
    deliverableEn: string;
  };
}

// ============================================================================
// AUDIT SUR PLACE (TPE/artisans/commerçants) — 1 journée complète sur site,
// 1190 € HT présentiel (Will 2026-05-31 : suppression du 490 € distanciel).
// ============================================================================

const FLASH_BENEFITS: ReadonlyArray<AuditBenefit> = [
  {
    icon: Inbox,
    titleFr: "Cartographie écrite de votre activité",
    titleEn: "Written map of your activity",
    bodyFr:
      "Une journée sur place à passer en revue vos tâches réelles, poste par poste. Vous récupérez la carte écrite de votre activité : chronophages classés par temps passé estimé, outils déjà en place, et en face de chacun ce que l'IA peut reprendre — ou pas.",
    bodyEn:
      "A day on site reviewing your real tasks, role by role. You get the written map of your activity: time-sinks ranked by estimated time spent, tools already in place, and against each one what AI can take over — or not.",
  },
  {
    icon: Sparkles,
    titleFr: "Prompts testés devant vous, puis remis",
    titleEn: "Prompts tested in front of you, then handed over",
    bodyFr:
      "Pas de slides théoriques : on teste l'IA en direct sur 2-3 cas réels de votre quotidien. Ceux qui fonctionnent sont consignés dans le rapport, prêts à copier-coller dans vos outils — vous les réutilisez dès le lendemain, sans nous.",
    bodyEn:
      "No theoretical slides: we test AI live on 2-3 real cases from your daily work. Those that work are recorded in the report, ready to copy-paste into your tools — you reuse them the next day, without us.",
  },
  {
    icon: Target,
    titleFr: "Plan d'action écrit",
    titleEn: "Written action plan",
    bodyFr:
      "Rapport de synthèse : outils recommandés avec leur coût mensuel, les premières actions à lancer, classées par impact et par facilité, ordre de grandeur du temps libéré chaque mois. De quoi trancher seul·e ce que vous lancez en premier.",
    bodyEn:
      "Synthesis report: recommended tools with their monthly cost, the first actions to launch, ranked by impact and ease, order of magnitude of the time freed each month. Enough to decide on your own what to start first.",
  },
  {
    icon: ShieldCheck,
    titleFr: "Confidentialité totale",
    titleEn: "Total confidentiality",
    bodyFr:
      "Vos données restent les vôtres. Aucune utilisation pour entraîner les modèles (comptes Anthropic Team / Enterprise). Confidentialité contractuelle garantie avant tout échange, y compris sur le contenu du rapport.",
    bodyEn:
      "Your data stays yours. No training use (Anthropic Team / Enterprise accounts). Contractual confidentiality guaranteed before any exchange, including on the report's content.",
  },
];

const FLASH_SCHEDULE: ReadonlyArray<AuditScheduleItem> = [
  {
    time: "Jour J",
    titleFr: "Point téléphonique",
    titleEn: "Phone check-in",
    descriptionFr: "Vous nous décrivez votre contexte, on cale la zone d'usage prioritaire.",
    descriptionEn: "You describe your context, we lock the priority use area.",
  },
  {
    time: "Jour de l'audit",
    titleFr: "Diagnostic sur site",
    titleEn: "On-site diagnosis",
    descriptionFr:
      "1 journée complète 9 h-17 h dans vos locaux : observation terrain, démos IA sur vos propres cas avec votre équipe, cartographie de toute l'activité.",
    descriptionEn:
      "1 full day 9 a.m.-5 p.m. on your premises: field observation, AI demos on your real cases with your team, mapping of the whole activity.",
  },
  {
    time: "Après l'audit",
    titleFr: "Remise du rapport de synthèse",
    titleEn: "Synthesis report handover",
    descriptionFr:
      "PDF 8-15 pages : cartographie, outils recommandés et leur coût, prompts testés, premières actions classées, ordre de grandeur du temps libéré chaque mois.",
    descriptionEn:
      "8-15 page PDF: mapping, recommended tools and their cost, tested prompts, first actions ranked, order of magnitude of the time freed each month.",
  },
];

const FLASH_FAQ: ReadonlyArray<AuditFaq> = [
  {
    qFr: "Pourquoi l'audit se fait-il sur place ?",
    qEn: "Why is the audit done on site?",
    aFr: "Une journée complète dans vos locaux permet de capter ce qui ne s'écrit pas : frictions d'équipe, outils en place, processus oraux. On voit l'IA opérer sur vos propres cas, avec vos équipes — c'est ce qui rend le plan réellement actionnable.",
    aEn: "A full day on your premises captures what isn't written down: team friction, existing tools, oral processes. We see AI operate on your real cases, with your teams — that's what makes the plan truly actionable.",
  },
  {
    qFr: "Qu'est-ce qu'on nous remet exactement, et sous quelle forme ?",
    qEn: "What exactly do we receive, and in what form?",
    aFr: "Un rapport écrit de 8 à 15 pages, en PDF, structuré en quatre parties : la cartographie de votre activité (chronophages classés par temps passé estimé), les outils recommandés avec leur coût mensuel et leur cadre RGPD, les prompts testés devant vous pendant la journée, et les premières actions à lancer, classées par impact et par facilité de mise en œuvre. Chaque quick-win porte un ordre de grandeur du temps libéré chaque mois si vous le mettez en place — une estimation de travail, pas un engagement de résultat. Le document est rédigé pour être exécuté par vous, sans nous.",
    aEn: "A written 8 to 15 page PDF report, in four parts: the map of your activity (time-sinks ranked by estimated time spent), the recommended tools with their monthly cost and GDPR framing, the prompts tested in front of you during the day, and the first actions to launch, ranked by impact and ease of implementation. Each quick-win carries an order of magnitude of the time freed each month if you implement it — a working estimate, not a commitment on results. The document is written to be executed by you, without us.",
  },
  {
    qFr: "Pour qui est-ce vraiment fait ?",
    qEn: "Who is this really for?",
    aFr: `Entreprises, indépendant·e·s, freelances et professions libérales dont l'activité tient dans une journée d'observation. Si plusieurs services sont concernés, l'audit Stratégique PME est mieux calibré.`,
    aEn: `Businesses, independents and freelancers whose activity fits into one day of observation. If several departments are concerned, the Strategic SME audit is better calibrated.`,
  },
  {
    qFr: "Que se passe-t-il après l'audit ?",
    qEn: "What happens after the audit?",
    aFr: "Vous repartez avec un plan actionnable directement par vos soins. Si vous voulez aller plus loin, on bascule vers une intervention équipe (formation) ou une implémentation IA (module Implémentation). Pas d'engagement caché — vous décidez en autonomie.",
    aEn: "You leave with a plan actionable by yourself. To go further, we switch to a team session (training) or AI implementation (Implementation module). No hidden commitment — you decide in autonomy.",
  },
];

const FLASH_SUB_TIERS: ReadonlyArray<AuditSubTierCard> = [
  {
    subTierId: "audit-flash-onsite",
    labelFr: "Audit sur place · 1 journée",
    labelEn: "On-site audit · 1 day",
    rangeFr: "Toute l'entreprise · sur site",
    rangeEn: "Whole company · on site",
    priceLabelFr: formatSubTierPrice(SUB_FLASH_ONSITE, "fr"),
    priceLabelEn: formatSubTierPrice(SUB_FLASH_ONSITE, "en", { compact: true }),
    bodyFr:
      "1 journée complète dans vos locaux (9 h-17 h). Vous voyez l'IA opérer sur vos propres cas avec votre équipe. Rapport écrit de 8 à 15 pages, prompts testés et quick-wins classés. Réservation directe sur le calendrier.",
    bodyEn:
      "1 full day on your premises (9 a.m.-5 p.m.). You see AI operate on your real cases with your team. Written 8 to 15 page report, tested prompts and ranked quick-wins. Direct booking on the calendar.",
    ctaType: "calendar",
    calendarSlug: "audit-flash-onsite",
  },
];

// ============================================================================
// CIBLÉ — 3 sous-tiers : Solo / Standard / Avancé
// ============================================================================

const CIBLE_BENEFITS: ReadonlyArray<AuditBenefit> = [
  {
    icon: Compass,
    titleFr: "Cartographie complète d'un département",
    titleEn: "Complete mapping of one department",
    bodyFr:
      "Marketing, RH, opérations, finance, juridique, support : on choisit un département prioritaire et on cartographie TOUS ses processus. Vous récupérez cette carte : pour chaque processus, la volumétrie traitée, le temps passé estimé, l'outil en place et la friction constatée. C'est votre photo de départ, et votre point de comparaison plus tard.",
    bodyEn:
      "Marketing, HR, ops, finance, legal, support: we pick a priority department and map ALL its processes. You get that map: for each process, the volume handled, estimated time spent, the tool in place and the friction observed. Your baseline picture, and your comparison point later on.",
  },
  {
    icon: TrendingUp,
    titleFr: "Tableau de scoring des opportunités",
    titleEn: "Opportunity scoring table",
    bodyFr:
      "Chaque opportunité IA est notée sur trois axes : gain estimé, complexité technique, délai de mise en œuvre. Le tableau vous est remis tel quel — vous arbitrez ligne par ligne ce que vous lancez, ce qui attend, ce que vous abandonnez, et vous pouvez le rejouer dans six mois.",
    bodyEn:
      "Each AI opportunity is scored on three axes: estimated gain, technical complexity, implementation delay. The table is handed over as is — you arbitrate line by line what you start, what waits, what you drop, and you can rerun it in six months.",
  },
  {
    icon: Workflow,
    titleFr: "Plan d'exécution priorisé et chiffré",
    titleEn: "Prioritised, costed execution plan",
    bodyFr:
      "Roadmap 3-12 mois avec phases, charges, dépendances et points de décision. Chaque chantier porte son coût de mise en œuvre et le gain de temps estimé : le budget se défend en interne sans retravail, et l'exécution revient à vos équipes (ou à nous via le module Implémentation IA).",
    bodyEn:
      "3-12 month roadmap with phases, workload, dependencies and decision points. Each project carries its implementation cost and estimated time gain: the budget stands up internally without rework, and execution goes to your teams (or to us via the AI Implementation module).",
  },
  {
    icon: ShieldCheck,
    titleFr: "Souveraineté & RGPD",
    titleEn: "Sovereignty & GDPR",
    bodyFr:
      "Chaque recommandation est cadrée RGPD (où sont stockées les données, qui y accède, quel modèle, quelle base juridique) et sa compatibilité AI Act 2026 est vérifiée. Ces éléments figurent noir sur blanc dans la fiche de l'opportunité : votre DPO ou votre conseil peut les relire sans nous solliciter.",
    bodyEn:
      "Each recommendation is GDPR-framed (where data is stored, who accesses it, what model, what legal basis) and its 2026 AI Act compatibility is checked. These appear in writing on the opportunity sheet: your DPO or counsel can review them without involving us.",
  },
];

const CIBLE_SCHEDULE: ReadonlyArray<AuditScheduleItem> = [
  {
    time: "Phase 1",
    titleFr: "Cadrage + interviews terrain",
    titleEn: "Framing + field interviews",
    descriptionFr: "Entretiens avec les collaborateurs du département cible + collecte documents.",
    descriptionEn: "Interviews with target department staff + document collection.",
  },
  {
    time: "Phase 2",
    titleFr: "Cartographie & scoring",
    titleEn: "Mapping & scoring",
    descriptionFr: "Cartographie processus, scoring opportunités IA, benchmark outils.",
    descriptionEn: "Process mapping, AI opportunity scoring, tool benchmark.",
  },
  {
    time: "Phase 3",
    titleFr: "Restitution + plan d'exécution",
    titleEn: "Restitution + execution plan",
    descriptionFr:
      "Atelier de restitution 2 h avec vos équipes, puis remise du rapport et du plan chiffré (10-40 pages selon le format).",
    descriptionEn:
      "2 h restitution workshop with your teams, then handover of the report and costed plan (10-40 pages depending on format).",
  },
];

const CIBLE_FAQ: ReadonlyArray<AuditFaq> = [
  {
    qFr: "Quelle différence entre les 3 sous-tiers Solo / Standard / Avancé ?",
    qEn: "What's the difference between Solo / Standard / Advanced sub-tiers?",
    aFr: `Solo : à distance, périmètre simple, 1 sous-fonction d'un département. Standard : mix site + visio, 1 département complet. Avancé : service complexe, multi-acteurs, intégrations techniques approfondies. Chaque niveau est chiffré sur devis, après un premier échange gratuit qui permet de choisir ensemble.`,
    aEn: `Solo: remote, simple scope, 1 sub-function of a department. Standard: mix on-site + remote, 1 full department. Advanced: complex service, multi-stakeholder, deep technical integrations. Each level is quoted on request, after a free 45-minute meeting that helps choose together.`,
  },
  {
    qFr: "Que contient exactement le livrable, et à quoi sert-il ensuite ?",
    qEn: "What exactly does the deliverable contain, and what is it used for afterwards?",
    aFr: "Un rapport PDF de 10 à 40 pages selon le format retenu, remis pendant un atelier de restitution de 2 h. Quatre blocs : la carte des processus du département (volumétrie, temps passé estimé, outils, frictions) ; une fiche par opportunité IA (gain estimé, complexité, délai, outil pressenti, cadre RGPD) ; le tableau de scoring qui les compare ; le plan d'exécution 3-12 mois, phasé et chiffré. Après l'atelier, le document sert de dossier d'arbitrage budgétaire, de cahier des charges pour consulter un prestataire, et de feuille de route pour vos équipes.",
    aEn: "A 10 to 40 page PDF report depending on the chosen format, handed over during a 2 h restitution workshop. Four blocks: the department process map (volumes, estimated time spent, tools, frictions); one sheet per AI opportunity (estimated gain, complexity, delay, candidate tool, GDPR framing); the scoring table comparing them; the phased, costed 3-12 month execution plan. After the workshop, the document serves as a budget arbitration file, a specification to consult a provider, and a roadmap for your teams.",
  },
  {
    qFr: "Combien de temps prend l'audit complet ?",
    qEn: "How long does the full audit take?",
    aFr: "Cela dépend de la complexité du département, des documents disponibles et de la disponibilité des personnes à interviewer. La mission suit trois temps : cadrage et entretiens, puis cartographie et scoring, puis restitution et plan. Le calendrier, démarrage compris, se fixe avec vous, au devis.",
    aEn: "It depends on how complex the department is, which documents exist and when the people to interview are free. The mission runs in three steps: framing and interviews, then mapping and scoring, then restitution and plan. The schedule, start date included, is agreed with you in the quote.",
  },
  {
    qFr: "Qui mobilisez-vous chez nous ?",
    qEn: "Who do you mobilise on our side?",
    aFr: "3 à 8 interviews de 45 min selon la taille du département : 1 sponsor exécutif, 2-3 managers, 2-4 opérationnels. Plus documents (procédures, volumétrie, KPI actuels). Charge totale interne : 6-10 h cumulées sur la durée de la mission.",
    aEn: "3 to 8 45-min interviews depending on department size: 1 exec sponsor, 2-3 managers, 2-4 operators. Plus documents (procedures, volumes, current KPIs). Total internal load: 6-10 h over the whole mission.",
  },
];

const CIBLE_SUB_TIERS: ReadonlyArray<AuditSubTierCard> = [
  {
    subTierId: "audit-cible-solo",
    labelFr: "Ciblé Solo",
    labelEn: "Targeted Solo",
    rangeFr: "À distance · périmètre simple",
    rangeEn: "Remote · simple scope",
    priceLabelFr: formatSubTierPrice(SUB_CIBLE_SOLO, "fr"),
    priceLabelEn: formatSubTierPrice(SUB_CIBLE_SOLO, "en", { compact: true }),
    bodyFr:
      "1 sous-fonction d'un département (ex. : 1 typologie de mails du support). 100 % à distance, rapport 10-15 pages : carte des processus, fiches d'opportunité, tableau de scoring et plan chiffré. Restitution en visio.",
    bodyEn:
      "1 sub-function of a department (e.g.: 1 mail category of support). 100 % remote, 10-15 page report: process map, opportunity sheets, scoring table and costed plan. Remote restitution.",
    ctaType: "contact",
    contactObject: "audit-cible-solo",
  },
  {
    subTierId: "audit-cible-standard",
    labelFr: "Ciblé Standard",
    labelEn: "Targeted Standard",
    rangeFr: "Mix site + visio",
    rangeEn: "Mix on-site + remote",
    priceLabelFr: formatSubTierPrice(SUB_CIBLE_STANDARD, "fr"),
    priceLabelEn: formatSubTierPrice(SUB_CIBLE_STANDARD, "en", { compact: true }),
    bodyFr:
      "1 département complet (marketing, RH, ops, finance, juridique, support). Mix site + visio. Rapport 20-25 pages et plan d'exécution 3-12 mois, remis en atelier de restitution de 2 h avec vos équipes.",
    bodyEn:
      "1 full department (marketing, HR, ops, finance, legal, support). Mix on-site + remote. 20-25 page report and 3-12 month execution plan, handed over in a 2 h restitution workshop with your teams.",
    ctaType: "contact",
    contactObject: "audit-cible-standard",
    isFeatured: true,
  },
  {
    subTierId: "audit-cible-avance",
    labelFr: "Ciblé Avancé",
    labelEn: "Targeted Advanced",
    rangeFr: "Service complexe, multi-acteurs",
    rangeEn: "Complex, multi-stakeholder",
    priceLabelFr: formatSubTierPrice(SUB_CIBLE_AVANCE, "fr"),
    priceLabelEn: formatSubTierPrice(SUB_CIBLE_AVANCE, "en", { compact: true }),
    bodyFr:
      "Département avec intégrations techniques (CRM, ERP, outils legacy) ou multi-équipes. Rapport 30-40 pages, intégrations cartographiées et prérequis techniques listés — de quoi consulter un intégrateur sur une base précise.",
    bodyEn:
      "Department with technical integrations (CRM, ERP, legacy tools) or multi-team. 30-40 page report, mapped integrations and listed technical prerequisites — enough to consult an integrator on a precise basis.",
    ctaType: "contact",
    contactObject: "audit-cible-avance",
  },
];

// ============================================================================
// STRATÉGIQUE PME — 2 sous-tiers : quelques services / toute l'entreprise
// ============================================================================

const PME_BENEFITS: ReadonlyArray<AuditBenefit> = [
  {
    icon: Network,
    titleFr: "Cartographie multi-départements",
    titleEn: "Multi-department mapping",
    bodyFr:
      "2 à 4 services majeurs cartographiés (commercial, marketing, ops, RH, finance, juridique). Vous obtenez une vue d'ensemble cohérente des opportunités IA de TOUTE l'entreprise, pas d'un seul silo — avec les doublons entre services et les processus à mutualiser identifiés noir sur blanc.",
    bodyEn:
      "2 to 4 major services mapped (sales, marketing, ops, HR, finance, legal). You get a coherent overview of the WHOLE company's AI opportunities, not just one silo — with duplicates between departments and processes to pool identified in writing.",
  },
  {
    icon: Eye,
    titleFr: "Roadmap 12-24 mois chiffrée",
    titleEn: "Costed 12-24 month roadmap",
    bodyFr:
      "Phases, charges internes, points de décision et indicateurs de suivi : chaque phase porte son budget et ce qu'elle conditionne. Le document est calibré pour être présenté tel quel en CODIR et faire trancher les investissements IA des deux prochaines années.",
    bodyEn:
      "Phases, internal workload, decision points and tracking indicators: each phase carries its budget and what it unlocks. The document is calibrated to be presented as is to the board and to settle the next two years' AI investments.",
  },
  {
    icon: Lightbulb,
    titleFr: "Quick-wins à déployer en premier",
    titleEn: "Quick-wins to deploy first",
    bodyFr:
      "Des quick-wins activables immédiatement par vos équipes (ou par nous), pendant que la stratégie long terme se met en place. Chacun est livré avec sa marche à suivre, son coût et l'indicateur à relever — vous mesurez l'effet sur vos propres chiffres, sans attendre la fin de la roadmap.",
    bodyEn:
      "Quick-wins activable immediately by your teams (or by us), while the long-term strategy ramps up. Each comes with its steps, its cost and the indicator to track — you measure the effect on your own figures, without waiting for the end of the roadmap.",
  },
  {
    icon: ShieldCheck,
    titleFr: "Conformité AI Act + RGPD by default",
    titleEn: "AI Act + GDPR compliance by default",
    bodyFr:
      "Chaque recommandation est validée RGPD (base juridique, transferts hors UE, DPIA) et AI Act 2026 (catégorie de risque, obligations de transparence, supervision humaine). Ces analyses sont annexées au plan : votre DPO et votre conseil juridique les reprennent directement.",
    bodyEn:
      "Each recommendation is GDPR-validated (legal basis, non-EU transfers, DPIA) and 2026 AI Act (risk category, transparency obligations, human oversight). These analyses are annexed to the plan: your DPO and legal counsel can take them straight over.",
  },
];

const PME_SCHEDULE: ReadonlyArray<AuditScheduleItem> = [
  {
    time: "Phase 1",
    titleFr: "Cadrage + 8-12 interviews",
    titleEn: "Framing + 8-12 interviews",
    descriptionFr: "Cadrage exécutif + interviews managers de 2-4 départements.",
    descriptionEn: "Executive framing + manager interviews across 2-4 departments.",
  },
  {
    time: "Phase 2",
    titleFr: "Cartographie + benchmark + scoring",
    titleEn: "Mapping + benchmark + scoring",
    descriptionFr: "Cartographie processus, benchmark concurrents, scoring opportunités.",
    descriptionEn: "Process mapping, competitor benchmark, opportunity scoring.",
  },
  {
    time: "Phase 3",
    titleFr: "Plan d'exécution + restitution à la direction",
    titleEn: "Execution plan + restitution to management",
    descriptionFr:
      "Plan détaillé 12-24 mois, remis et déroulé en restitution à la direction de 3 h, suivie d'un Q&A sur les arbitrages.",
    descriptionEn:
      "Detailed 12-24 month plan, handed over and walked through in a 3 h restitution to management, followed by a Q&A on trade-offs.",
  },
];

const PME_FAQ: ReadonlyArray<AuditFaq> = [
  {
    qFr: `Quelle différence entre quelques services et toute l'entreprise ?`,
    qEn: `What's the difference between a few departments and the whole company?`,
    aFr: "Quelques services : 2 services majeurs cartographiés, 8 interviews, plan 25-30 pages. Toute l'entreprise : 3-4 services, 15 interviews, plan 40-60 pages, restitution à la direction dédiée. La complexité organisationnelle croît avec le nombre de services.",
    aEn: "A few departments: 2 major services mapped, 8 interviews, 25-30 page plan. The whole company: 3-4 services, 15 interviews, 40-60 page plan, dedicated restitution to management. Organisational complexity grows with the number of departments.",
  },
  {
    qFr: "Que contient le plan remis, et qui peut s'en servir ?",
    qEn: "What does the delivered plan contain, and who can use it?",
    aFr: "Le plan remis est un document de 25 à 60 pages, déroulé en restitution à la direction. Il réunit la cartographie des 2 à 4 services audités, une fiche par opportunité IA (gain estimé, complexité, délai, coût, cadre RGPD et catégorie AI Act), une roadmap de 12 à 24 mois et des quick-wins à activer en priorité. La direction, les managers et le DPO y trouvent chacun leur lecture.",
    aEn: "The delivered plan is a 25 to 60 page document, walked through in a restitution to management. It brings together the map of the 2 to 4 audited departments, one sheet per AI opportunity (estimated gain, complexity, delay, cost, GDPR framing and AI Act category), a 12 to 24 month roadmap and quick-wins to activate first. Leadership, managers and the DPO each find their own reading.",
  },
  {
    qFr: "Quelle charge interne pendant l'audit ?",
    qEn: "What's the internal load during the audit?",
    aFr: "8 à 15 h cumulées sur la mission, selon votre taille : 1 sponsor exécutif (3 h), 4-6 managers (8 h), 4-8 opérationnels (4 h). Pas de gel d'activité — interviews planifiées au fil de l'eau.",
    aEn: "8 to 15 h cumulative over the mission, depending on your size: 1 exec sponsor (3 h), 4-6 managers (8 h), 4-8 operators (4 h). No activity freeze — interviews scheduled progressively.",
  },
  {
    qFr: "Et après l'audit, comment passer à l'action ?",
    qEn: "After the audit, how do we move to action?",
    aFr: "Après l'audit, le plan stratégique distingue les quick-wins, activables seuls, et les chantiers structurants, qui demandent un sprint dédié. Pour ces derniers, vous pouvez passer au module Implémentation IA, sur devis écrit. Le plan est rédigé pour que vos équipes sachent quoi lancer en premier, dans quel ordre et avec quels outils, sans attendre.",
    aEn: "After the audit, the strategic plan separates quick-wins, which can be activated on their own, from structuring projects, which need a dedicated sprint. For the latter you can move to the AI Implementation module, on a written quote. The plan is written so your teams know what to launch first, in which order and with which tools, without waiting.",
  },
];

const PME_SUB_TIERS: ReadonlyArray<AuditSubTierCard> = [
  {
    subTierId: "audit-strategique-pme-20-50",
    labelFr: "Quelques services",
    labelEn: "A few departments",
    rangeFr: "2 services majeurs",
    rangeEn: "2 major services",
    priceLabelFr: formatSubTierPrice(SUB_PME_20_50, "fr"),
    priceLabelEn: formatSubTierPrice(SUB_PME_20_50, "en", { compact: true }),
    bodyFr:
      "PME en croissance, 1er audit IA d'envergure. 2 services majeurs cartographiés, 8 interviews, plan 25-30 pages.",
    bodyEn:
      "Growing SME, 1st serious AI audit. 2 major services mapped, 8 interviews, 25-30 page plan.",
    ctaType: "contact",
    contactObject: "audit-strategique-pme-20-50",
  },
  {
    subTierId: "audit-strategique-pme-50-250",
    labelFr: "Toute l'entreprise",
    labelEn: "Whole company",
    rangeFr: "3-4 services majeurs",
    rangeEn: "3-4 major services",
    priceLabelFr: formatSubTierPrice(SUB_PME_50_250, "fr"),
    priceLabelEn: formatSubTierPrice(SUB_PME_50_250, "en", { compact: true }),
    bodyFr:
      "PME structurée multi-services, ambition IA forte. 3-4 services, 15 interviews, plan 40-60 pages, restitution à la direction dédiée.",
    bodyEn:
      "Structured multi-department SME, strong AI ambition. 3-4 services, 15 interviews, 40-60 page plan, dedicated restitution to management.",
    ctaType: "contact",
    contactObject: "audit-strategique-pme-50-250",
    isFeatured: true,
  },
];

// ============================================================================
// CONFIG MAP
// ============================================================================

export const AUDIT_DETAIL_CONFIGS: Record<AuditTier, AuditDetailConfig> = {
  "audit-flash": {
    tier: "audit-flash",
    titleFr: "Audit IA sur place",
    titleEn: "On-site AI audit",
    titleEmFr: "1 journée complète · sur site",
    titleEmEn: "1 full day · on site",
    infoCard: {
      scopeFr: "Toute l'entreprise · sur site",
      scopeEn: "Whole company · on site",
      durationFr: "1 journée complète (9 h-17 h)",
      durationEn: "1 full day (9 a.m.-5 p.m.)",
      formatFr: "Présentiel dans vos locaux",
      formatEn: "On site, at your premises",
      audienceFr: "Entreprises · artisans · commerçants · indépendants",
      audienceEn: "Businesses · artisans · retailers · freelancers",
      deliverableFr:
        "Rapport 8-15 pages : cartographie, outils chiffrés, prompts testés, premières actions classées",
      deliverableEn:
        "8-15 page report: mapping, costed tools, tested prompts, first actions ranked",
    },
    promiseFr: `Audit IA complet pour TPE, artisan ou commerçant. Une journée complète sur place : on cartographie toute votre activité, on teste l'IA en live sur vos propres cas, et vous recevez un rapport écrit de 8 à 15 pages — outils chiffrés, prompts testés, premières actions classées par impact. De quoi décider seul·e par quoi commencer.`,
    promiseEn: `Complete AI audit for a small business, artisan or retailer. One full day on site: we map your entire activity, test AI live on your real cases, and you receive a written 8 to 15 page report — costed tools, tested prompts, first actions ranked by impact. Enough to decide on your own where to start.`,
    chipsFr: ["Rapport écrit de 8 à 15 pages", "Prompts testés remis", "Confidentialité totale"],
    chipsEn: ["8-15 page written report", "Tested prompts handed over", "Total confidentiality"],
    benefits: FLASH_BENEFITS,
    schedule: FLASH_SCHEDULE,
    scheduleEyebrowFr: "Déroulé type · 3 temps",
    scheduleEyebrowEn: "Standard flow · 3 steps",
    scheduleDescriptionFr:
      "De la prise de contact au livrable, voici comment se déroule un audit sur place.",
    scheduleDescriptionEn:
      "From first contact to deliverable, here's how an on-site audit unfolds.",
    subTiers: FLASH_SUB_TIERS,
    faq: FLASH_FAQ,
    ctaPrimaryLabelFr: "Réserver l'audit sur place",
    ctaPrimaryLabelEn: "Book the on-site audit",
    heroImage: {
      src: "/images/axion-ia-audit-ia-entreprise-prete-intelligence-artificielle-banniere.webp",
      altFr:
        "Audit IA sur place pour TPE — une journée complète dans vos locaux pour rendre votre entreprise prête à l'IA, avec cartographie des usages et plan d'action chiffré.",
      altEn:
        "On-site AI audit for small businesses — one full day on your premises to make your company AI-ready, with use-case mapping and a costed action plan.",
    },
    heroMetaFr: "1 journée sur site · 9 h-17 h · rapport écrit et plan chiffré",
    heroMetaEn: "1 day on site · 9 a.m.-5 p.m. · written report and costed plan",
    forWhomFr: [
      "Activité observable en une journée",
      "Artisans, commerçants, professions libérales",
      "Indépendant·e·s & freelances qui veulent un cap clair",
    ],
    forWhomEn: [
      "Activity that can be observed in one day",
      "Artisans, retailers, liberal professions",
      "Freelancers who want a clear direction",
    ],
    deliverables: [
      {
        titleFr: "Rapport d'audit 8-15 pages",
        titleEn: "8-15 page audit report",
        descFr:
          "PDF : cartographie de votre activité, opportunités IA priorisées, outils recommandés avec leur coût mensuel, ordre de grandeur du temps libéré. Le document sur lequel vous décidez d'investir — ou de ne pas investir.",
        descEn:
          "PDF: map of your activity, prioritised AI opportunities, recommended tools with their monthly cost, order of magnitude of time freed. The document you decide on — whether to invest or not.",
      },
      {
        titleFr: "Bibliothèque de prompts testés",
        titleEn: "Library of tested prompts",
        descFr:
          "Les prompts essayés en direct pendant la journée sur vos propres cas, consignés tels quels dans le rapport, prêts à copier-coller dans vos outils. Utilisables dès le lendemain, sans nous rappeler.",
        descEn:
          "The prompts tried live during the day on your own cases, recorded as they are in the report, ready to copy-paste into your tools. Usable the very next day, without calling us back.",
      },
      {
        titleFr: "Les premières actions, classées",
        titleEn: "First actions, ranked",
        descFr:
          "Des actions concrètes activables immédiatement, classées par impact et par facilité de mise en œuvre, chacune avec sa marche à suivre et son coût d'outillage. Vous savez par laquelle commencer lundi matin.",
        descEn:
          "Concrete actions you can activate immediately, ranked by impact and ease of implementation, each with its steps and tooling cost. You know which one to start with on Monday morning.",
      },
    ],
  },
  "audit-cible": {
    tier: "audit-cible",
    titleFr: "Audit Ciblé",
    titleEn: "Targeted audit",
    titleEmFr: "1 département · plan chiffré",
    titleEmEn: "1 department · costed plan",
    infoCard: {
      scopeFr: "1 département ciblé",
      scopeEn: "1 targeted department",
      durationFr: "Selon le périmètre",
      durationEn: "Depends on scope",
      formatFr: "À distance ou mix site + visio",
      formatEn: "Remote or mix on-site + remote",
      audienceFr: "PME · 1 département (marketing, RH, ops, finance, juridique, support)",
      audienceEn: "SME · 1 department (marketing, HR, ops, finance, legal, support)",
      deliverableFr:
        "Rapport 10-40 pages : carte des processus, fiches d'opportunité, tableau de scoring, plan chiffré 3-12 mois — remis en atelier de restitution (2 h)",
      deliverableEn:
        "10-40 page report: process map, opportunity sheets, scoring table, costed 3-12 month plan — handed over in a 2 h restitution workshop",
    },
    h1Fr: "Audit IA d’un service :",
    h1EmFr: "un plan chiffré en main",
    metaDescriptionFr:
      "Un service vous coûte trop cher ? L’audit IA repère les tâches que l’IA peut prendre, les compare et chiffre le plan pour votre budget. Sur devis écrit.",
    reponseDirecteFr:
      "L’audit IA ciblé passe un seul service de votre entreprise au crible : marketing, RH, finance, juridique, opérations ou support. Nos collaborateurs cartographient ses tâches, repèrent celles que l’IA peut prendre en charge et les comparent. Vous recevez un rapport avec un plan chiffré, remis lors d’un atelier de restitution. Sur devis écrit.",
    promiseFr: `Audit IA focalisé sur 1 département précis (marketing, RH, opérations, finance, juridique, support). Vous repartez avec la carte de ses processus, une fiche par opportunité IA, le tableau de scoring qui les compare et un plan d'exécution 3-12 mois chiffré — remis en atelier de restitution, prêt à défendre en budget. 3 niveaux Solo · Standard · Avancé selon la complexité, sur devis.`,
    promiseEn: `AI audit focused on 1 specific department (marketing, HR, ops, finance, legal, support). You leave with the map of its processes, one sheet per AI opportunity, the scoring table comparing them and a costed 3-12 month execution plan — handed over in a restitution workshop, ready to defend in budget. 3 levels: Solo · Standard · Advanced depending on complexity, on request.`,
    chipsFr: [
      "Carte des processus remise",
      "Tableau de scoring des opportunités",
      "Plan chiffré 3-12 mois",
    ],
    chipsEn: ["Process map handed over", "Opportunity scoring table", "Costed 3-12 month plan"],
    benefits: CIBLE_BENEFITS,
    schedule: CIBLE_SCHEDULE,
    scheduleEyebrowFr: "Déroulé type · 3 temps",
    scheduleEyebrowEn: "Standard flow · 3 steps",
    scheduleDescriptionFr:
      "Une mission ciblée se déroule en 3 phases ; la complexité du département règle le calendrier, fixé avec vous au devis.",
    scheduleDescriptionEn:
      "A targeted mission unfolds in 3 phases; department complexity shapes the schedule, agreed with you in the quote.",
    subTiers: CIBLE_SUB_TIERS,
    faq: CIBLE_FAQ,
    ctaPrimaryLabelFr: "Choisir un format Ciblé",
    ctaPrimaryLabelEn: "Choose a Targeted format",
    heroMetaFr: "1 département · 3 phases · rapport et plan chiffré remis en atelier",
    heroMetaEn: "1 department · 3 phases · report and costed plan handed over in a workshop",
    forWhomFr: [
      "PME dont un département concentre l'essentiel des tâches répétitives",
      "Directions marketing, RH, opérations, finance, juridique ou support",
      "Équipes qui veulent un plan chiffré avant d'engager un budget IA",
    ],
    forWhomEn: [
      "SMEs where one department concentrates most of the lost time",
      "Marketing, HR, operations, finance, legal or support departments",
      "Teams who want a costed plan before committing an AI budget",
    ],
    deliverables: [
      {
        titleFr: "Carte des processus du département",
        titleEn: "Department process map",
        descFr:
          "Tous les processus du département, avec pour chacun la volumétrie traitée, le temps passé estimé, l'outil en place et la friction constatée. Votre photo de départ — et votre point de comparaison dans six mois.",
        descEn:
          "All the department's processes, each with the volume handled, estimated time spent, the tool in place and the friction observed. Your baseline picture — and your comparison point six months later.",
      },
      {
        titleFr: "Fiches d'opportunité + tableau de scoring",
        titleEn: "Opportunity sheets + scoring table",
        descFr:
          "Une fiche par cas d'usage IA (gain estimé, complexité technique, délai, outil pressenti, cadre RGPD) et le tableau qui les compare. Vous arbitrez ligne par ligne ce que vous lancez, ce qui attend, ce que vous abandonnez.",
        descEn:
          "One sheet per AI use case (estimated gain, technical complexity, delay, candidate tool, GDPR framing) and the table comparing them. You arbitrate line by line what you start, what waits, what you drop.",
      },
      {
        titleFr: "Plan d'exécution 3-12 mois chiffré",
        titleEn: "Costed 3-12 month execution plan",
        descFr:
          "Phases, charges, dépendances et points de décision, avec le coût de mise en œuvre en face de chaque chantier. Il sert de dossier de budget, de cahier des charges pour consulter un prestataire, ou de feuille de route pour vos équipes.",
        descEn:
          "Phases, workload, dependencies and decision points, with the implementation cost against each project. It works as a budget file, a specification to consult a provider, or a roadmap for your teams.",
      },
    ],
  },
  "audit-strategique-pme": {
    tier: "audit-strategique-pme",
    titleFr: "Audit Stratégique PME",
    titleEn: "SME Strategic audit",
    titleEmFr: "multi-départements · roadmap 12-24 mois",
    titleEmEn: "multi-department · 12-24 month roadmap",
    infoCard: {
      scopeFr: "Multi-départements (2 à 4 services)",
      scopeEn: "Multi-department (2 to 4 services)",
      durationFr: "Selon le périmètre",
      durationEn: "Depends on scope",
      formatFr: "Mix site + visio · restitution à la direction",
      formatEn: "Mix on-site + remote · management read-out",
      audienceFr: "PME · plusieurs services concernés",
      audienceEn: "SMEs · several departments concerned",
      deliverableFr:
        "Plan 25-60 pages : cartographie, fiches d'opportunité, roadmap chiffrée 12-24 mois, quick-wins prioritaires — remis en restitution à la direction (3 h)",
      deliverableEn:
        "25-60 page plan: mapping, opportunity sheets, costed 12-24 month roadmap, priority quick-wins — handed over in a 3 h restitution to management",
    },
    h1Fr: "Audit stratégique IA pour PME :",
    h1EmFr: "décider avec un plan chiffré",
    metaDescriptionFr:
      "Plusieurs services pourraient gagner du temps avec l’IA : par où commencer ? Nous les auditons et chiffrons un plan d’action pour votre direction. Sur devis.",
    reponseDirecteFr:
      "L’audit stratégique IA s’adresse aux PME dont plusieurs services peuvent gagner du temps avec l’IA. Nos collaborateurs auditent ces services, repèrent les opportunités et remettent un plan d’action chiffré, phase par phase, présenté à votre comité de direction. Sur devis écrit.",
    promiseFr: `Audit IA complet multi-départements pour PME ambitieuses. Cartographie de 2 à 4 services majeurs, une fiche par opportunité IA, roadmap 12-24 mois chiffrée phase par phase et des quick-wins à activer en priorité — le tout remis et déroulé en restitution à la direction, prêt à servir de dossier d'arbitrage. 2 périmètres : quelques services ou toute l'entreprise, sur devis.`,
    promiseEn: `Full multi-department AI audit for ambitious SMEs. Mapping of 2 to 4 major departments, one sheet per AI opportunity, a 12-24 month roadmap costed phase by phase and quick-wins to activate first — all handed over and walked through in a restitution to management, ready to serve as an arbitration file. 2 scopes: a few departments or the whole company, on request.`,
    chipsFr: [
      "2-4 services cartographiés",
      "Roadmap chiffrée 12-24 mois",
      "Restitution à la direction 3 h",
    ],
    chipsEn: [
      "2-4 departments mapped",
      "Costed 12-24 month roadmap",
      "3 h restitution to management",
    ],
    benefits: PME_BENEFITS,
    schedule: PME_SCHEDULE,
    scheduleEyebrowFr: "Déroulé type · 3 temps",
    scheduleEyebrowEn: "Standard flow · 3 steps",
    scheduleDescriptionFr:
      "Une mission stratégique PME se déroule en 3 phases, dont le calendrier dépend du périmètre et se fixe avec vous.",
    scheduleDescriptionEn:
      "A strategic SME mission unfolds in 3 phases, with a schedule that depends on scope and is agreed with you.",
    subTiers: PME_SUB_TIERS,
    faq: PME_FAQ,
    ctaPrimaryLabelFr: "Choisir un format Stratégique PME",
    ctaPrimaryLabelEn: "Choose a Strategic SME format",
    heroImage: {
      src: "/images/axion-ia-audit-ia-levier-croissance-mesurable-cartographie-roi-banniere.webp",
      altFr:
        "Audit IA stratégique pour PME — cartographie multi-départements, ROI chiffré et roadmap 12-24 mois pour faire de l'IA un levier de croissance mesurable.",
      altEn:
        "Strategic AI audit for SMEs — multi-department mapping, quantified ROI and a 12-24 month roadmap to turn AI into a measurable growth lever.",
    },
    heroMetaFr: "2-4 services · 3 phases · restitution à la direction",
    heroMetaEn: "2-4 departments · 3 phases · management read-out",
    forWhomFr: [
      "PME dont plusieurs services sont concernés",
      "Plusieurs services concernés par l'IA",
      "Dirigeant·e·s qui veulent une roadmap board-ready",
    ],
    forWhomEn: [
      "SMEs with several departments concerned",
      "Several departments impacted by AI",
      "Leaders who want a board-ready roadmap",
    ],
    deliverables: [
      {
        titleFr: "Cartographie multi-départements",
        titleEn: "Multi-department mapping",
        descFr:
          "2 à 4 services majeurs cartographiés, avec une fiche par opportunité IA (gain estimé, complexité, délai, coût de mise en œuvre, cadre RGPD). Les doublons entre services et les processus à mutualiser apparaissent noir sur blanc.",
        descEn:
          "2 to 4 major departments mapped, with one sheet per AI opportunity (estimated gain, complexity, delay, implementation cost, GDPR framing). Duplicates between departments and processes to pool appear in writing.",
      },
      {
        titleFr: "Roadmap 12-24 mois chiffrée",
        titleEn: "Costed 12-24 month roadmap",
        descFr:
          "Plan d'exécution par phases, avec charges internes, points de décision et indicateurs de suivi. Il se présente tel quel en CODIR : c'est le document sur lequel se tranche le budget IA des deux prochaines années.",
        descEn:
          "Phased execution plan, with internal workload, decision points and tracking indicators. It goes to the board as is: the document on which the next two years' AI budget is settled.",
      },
      {
        titleFr: "Quick-wins à activer en premier",
        titleEn: "Quick-wins to activate first",
        descFr:
          "Les premières actions à lancer pendant que la stratégie long terme se met en place. Chacune arrive avec sa marche à suivre, son coût et l'indicateur à relever pour en mesurer l'effet sur vos propres chiffres.",
        descEn:
          "The first actions to launch while the long-term strategy ramps up. Each comes with its steps, its cost and the indicator to track so you can measure the effect on your own figures.",
      },
    ],
  },
};
