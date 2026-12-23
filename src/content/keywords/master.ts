// src/content/keywords/master.ts
// AUTO-GENERATED — Mode G (6 phases + G7A + G7B + G7C + G8) + Mode H + Mode J + Mode M + Mode I — 2026-05-20
// Généré par Claude Sonnet 4.6 depuis PROMPT-KEYWORD-STRATEGY-MASTER-V1.md v1.2
//
// Modifier via admin console /admin/content-gen/keyword-engine
// ou éditer les fichiers g1-g6 / h-notoriete / j-presse / m-positionnements / i-geo puis relancer ce fichier.
//
// FILTRE APPLIQUÉ : seeds hors-positionnement exclus (certifications formation, outils tiers)

import type { KeywordSeed } from "./types";
import { lotsAllumes } from "./seeds-a-amorcer";

import { KW_AUDIT_G1 } from "./g1-audit";
import { KW_INTERVENTIONS_G2 } from "./g2-interventions";
import { KW_IMPLEMENTATION_G3, KW_CODAGE_G3 } from "./g3-implementation-codage";
import { KW_AEO_G4 } from "./g4-aeo";
import { KW_COMPARATIFS_G5, KW_PARTENAIRES_G5 } from "./g5-comparatifs-partenaires";
import { KW_SECTORIELS_G6, KW_COACHING_G6 } from "./g6-sectoriels-coaching";
import { KW_SECTEURS_G7A } from "./g7a-secteurs-tertiaire";
import { KW_SECTEURS_G7B } from "./g7b-secteurs-industrie";
import { KW_NOTORIETE_H } from "./h-notoriete";
import { KW_PRESSE_J } from "./j-presse";
import { KW_POSITIONNEMENTS_M } from "./m-positionnements";
import { KW_GEO_I } from "./i-geo";
import { KW_SUPPLEMENTS_X } from "./x-supplements";
import { KW_SECTEURS_G7C } from "./g7c-secteurs-conso-culture";
import { KW_AUDIENCES_G8 } from "./g8-audiences-manquantes";
import { KW_WEB_DIGITAL_G3B } from "./g3b-web-digital-augmente";
import { KW_BALANCE_G9 } from "./g9-balance";
// Phase 2 Sprint Perfection 2026-05-22 — 5 fichiers clusters (1400+ keywords)
import { KW_AUDIT_CLUSTERS } from "./g1c-audit-clusters";
import { KW_FORMATIONS_CLUSTERS } from "./g2c-formations-clusters";
import { KW_COACHING_CLUSTERS } from "./g6c-coaching-clusters";
import { KW_IMPLEMENTATIONS_CLUSTERS } from "./g3e-implementations-clusters";
import { KW_WEB_AUGMENTE_CLUSTERS } from "./g3f-web-augmente-clusters";
// Phase 2 expansions — couverture géo + secteurs + offres
import { KW_INTERVENTIONS_EXPANSION } from "./g-expansion-interventions";
import { KW_COACHING_EXPANSION, KW_IMPLEMENTATIONS_EXPANSION } from "./g-expansion-coaching-impl";
import { KW_AUDIT_EXPANSION, KW_WEB_EXPANSION } from "./g-expansion-audit-web";
// Phase 3 — Top-up équilibrage ≥250 par verticale
import { KW_PHASE3_TOPUP } from "./g-phase3-balance-topup";
// 2026-06-02 — split implémentation EXISTANT (brownfield) vs NEUF (greenfield)
import { KW_IMPL_EXISTANT_NEUF } from "./g3g-implementation-existant-neuf";
// 2026-06-02 — segmentation audit par maturité IA (DÉCOUVERTE vs AVANCÉ)
import { KW_AUDIT_MATURITE } from "./g1m-audit-maturite";
// 2026-06-02 — CSV formation : axe formationFormat (PONCTUEL vs RECURRENT vs TRANSVERSE)
import { KW_FORMATION_CLUSTERS_V2 } from "./g2m-formation-clusters";
// 2026-06-02 — CSV sites/saas : axe siteProjectType (AUGMENTATION vs NATIVE vs TRANSVERSE)
import { KW_SITES_SAAS_CLUSTERS } from "./g3h-sites-saas-clusters";
// 2026-06-02 — un-à-un (coaching 1-to-1) : extension keywords sur routes RÉELLES
import { KW_UN_A_UN_V2 } from "./g6m-un-a-un-clusters";

// Termes à filtrer :
// 1. Certifications et financements formation hors-positionnement
// 2. Outils tiers (Axion-IA ne se positionne pas sur ces outils spécifiques)
const BANNED_TERMS = [
  "OPCO",
  "Qualiopi",
  "CPF",
  "FIFPL",
  "FIF-PL",
  "CNFPT",
  "Datadock",
  "n8n",
  "zapier",
  "Zapier",
  "make.com",
  "Make.com",
  "Make vs",
  "Make ou n8n",
  "LangChain",
  // 2026-06-02 — Axion-IA n'a NI Qualiopi NI OPCO/CPF NI dispositif de
  // financement : interdiction de tout claim de financement/aide (publicité
  // trompeuse). NB : « Bpifrance »/« BPI » restent autorisés UNIQUEMENT comme
  // source de stats/rapports publics (jamais comme dispositif de financement).
  "financement",
  "subvention",
  "co-financ",
  "cofinanc",
  "finançable",
  "finançables",
  "aide publique",
  "aides publiques",
  "aide régionale",
  "aides régionales",
  "Pack IA",
];

function isClean(seed: KeywordSeed): boolean {
  const text = JSON.stringify(seed).toLowerCase();
  return !BANNED_TERMS.some((t) => text.toLowerCase().includes(t.toLowerCase()));
}

// ─── Exports par dimension sémantique ──────────────────────────────────────

export const KW_TRANSACTIONNEL: KeywordSeed[] = [
  ...KW_AUDIT_G1,
  ...KW_INTERVENTIONS_G2,
  ...KW_IMPLEMENTATION_G3,
  ...KW_CODAGE_G3,
  ...KW_WEB_DIGITAL_G3B,
  ...KW_SECTORIELS_G6,
  ...KW_COACHING_G6,
  ...KW_SECTEURS_G7A,
  ...KW_SECTEURS_G7B,
  ...KW_NOTORIETE_H,
  ...KW_POSITIONNEMENTS_M,
  ...KW_SUPPLEMENTS_X,
  ...KW_AUDIENCES_G8,
].filter((s) => s.intent === "transactionnel" && isClean(s));

export const KW_BENEFICE: KeywordSeed[] = [
  ...KW_AUDIT_G1,
  ...KW_INTERVENTIONS_G2,
  ...KW_IMPLEMENTATION_G3,
  ...KW_CODAGE_G3,
  ...KW_WEB_DIGITAL_G3B,
  ...KW_SECTEURS_G7A,
  ...KW_SECTEURS_G7B,
  ...KW_NOTORIETE_H,
  ...KW_POSITIONNEMENTS_M,
  ...KW_SUPPLEMENTS_X,
].filter((s) => s.intent === "benefice" && isClean(s));

export const KW_INFORMATIONNEL: KeywordSeed[] = [
  ...KW_AUDIT_G1,
  ...KW_INTERVENTIONS_G2,
  ...KW_IMPLEMENTATION_G3,
  ...KW_CODAGE_G3,
  ...KW_WEB_DIGITAL_G3B,
  ...KW_SECTORIELS_G6,
  ...KW_NOTORIETE_H,
  ...KW_PRESSE_J,
  ...KW_POSITIONNEMENTS_M,
  ...KW_GEO_I,
].filter((s) => s.intent === "informationnel" && isClean(s));

export const KW_AEO: KeywordSeed[] = [
  ...KW_AEO_G4,
  ...KW_AUDIT_G1,
  ...KW_INTERVENTIONS_G2,
  ...KW_WEB_DIGITAL_G3B,
  ...KW_SECTORIELS_G6,
  ...KW_SECTEURS_G7A,
  ...KW_SECTEURS_G7B,
  ...KW_SECTEURS_G7C,
  ...KW_GEO_I,
  ...KW_AUDIENCES_G8,
].filter((s) => s.intent === "aeo" && isClean(s));

export const KW_COMPARATIF: KeywordSeed[] = [
  ...KW_COMPARATIFS_G5,
  ...KW_POSITIONNEMENTS_M,
  ...KW_GEO_I,
].filter((s) => s.intent === "comparatif" && isClean(s));

export const KW_PARTENAIRE: KeywordSeed[] = [...KW_PARTENAIRES_G5].filter(
  (s) => s.intent === "partenaire" && isClean(s),
);

export const KW_SECTORIEL: KeywordSeed[] = [
  ...KW_SECTORIELS_G6,
  ...KW_SECTEURS_G7A,
  ...KW_SECTEURS_G7B,
  ...KW_SECTEURS_G7C,
  ...KW_AUDIT_G1,
  ...KW_INTERVENTIONS_G2,
  ...KW_IMPLEMENTATION_G3,
].filter((s) => s.intent === "sectoriel" && isClean(s));

// ─── Export GEO direct ───────────────────────────────────────────────────────

/** Tous les seeds Mode I — GEO (Generative Engine Optimization). Accès direct sans filtre. */
export const KW_GEO: KeywordSeed[] = KW_GEO_I.filter(isClean);

// ─── Export master ───────────────────────────────────────────────────────────

export const ALL_KEYWORD_SEEDS: KeywordSeed[] = [
  ...KW_TRANSACTIONNEL,
  ...KW_BENEFICE,
  ...KW_INFORMATIONNEL,
  ...KW_AEO,
  ...KW_COMPARATIF,
  ...KW_PARTENAIRE,
  ...KW_SECTORIEL,
  // Phase E Sprint Perfection 2026-05-22 — équilibrage verticales déficitaires
  ...KW_BALANCE_G9.filter(isClean),
  // Phase 2 Sprint Keywords Perfection 2026-05-22 — 5 verticales × 10-12 clusters
  ...KW_AUDIT_CLUSTERS.filter(isClean),
  ...KW_FORMATIONS_CLUSTERS.filter(isClean),
  ...KW_COACHING_CLUSTERS.filter(isClean),
  ...KW_IMPLEMENTATIONS_CLUSTERS.filter(isClean),
  ...KW_WEB_AUGMENTE_CLUSTERS.filter(isClean),
  // Expansions géo + secteurs + offres
  ...KW_AUDIT_EXPANSION.filter(isClean),
  ...KW_INTERVENTIONS_EXPANSION.filter(isClean),
  ...KW_COACHING_EXPANSION.filter(isClean),
  ...KW_IMPLEMENTATIONS_EXPANSION.filter(isClean),
  ...KW_WEB_EXPANSION.filter(isClean),
  // Phase 3 — top-up ≥250 par verticale
  ...KW_PHASE3_TOPUP.filter(isClean),
  // 2026-06-02 — implémentation EXISTANT vs NEUF + différenciateurs territoire bleu
  ...KW_IMPL_EXISTANT_NEUF.filter(isClean),
  // 2026-06-02 — audit segmenté par maturité IA (DÉCOUVERTE / AVANCÉ / TRANSVERSE)
  ...KW_AUDIT_MATURITE.filter(isClean),
  // 2026-06-02 — CSV formation : clusters PONCTUEL / RECURRENT / TRANSVERSE
  ...KW_FORMATION_CLUSTERS_V2.filter(isClean),
  // 2026-06-02 — CSV sites/saas : clusters AUGMENTATION / NATIVE / TRANSVERSE
  ...KW_SITES_SAAS_CLUSTERS.filter(isClean),
  // 2026-06-02 — un-à-un (coaching 1-to-1) : extension sur routes réelles
  ...KW_UN_A_UN_V2.filter(isClean),
  // SUJ-S2 et S5 : vides tant que leurs interrupteurs sont éteints.
  ...lotsAllumes(process.env),
];

// ─── Filtres utiles pour le Content Engine ───────────────────────────────────

export const PRIORITY_1 = ALL_KEYWORD_SEEDS.filter((s) => s.priorite === 1);
export const PRIORITY_2 = ALL_KEYWORD_SEEDS.filter((s) => s.priorite === 2);

export const BY_MODULE = (m: KeywordSeed["module"]) =>
  ALL_KEYWORD_SEEDS.filter((s) => s.module === m);

export const BY_CIBLE = (c: KeywordSeed["cible"]) => ALL_KEYWORD_SEEDS.filter((s) => s.cible === c);

export const BY_SECTEUR = (slug: string) => ALL_KEYWORD_SEEDS.filter((s) => s.secteur === slug);

/**
 * Filtre par paradigme d'implémentation (existant/neuf/transverse) — pour la
 * génération de contenu et le routage anti-cannibalisation des clusters
 * implémentation.
 */
export const BY_IMPL_TYPE = (t: NonNullable<KeywordSeed["implementationType"]>) =>
  ALL_KEYWORD_SEEDS.filter((s) => s.implementationType === t);

/**
 * Filtre par maturité IA de la cible (decouverte/avance/transverse) — pour la
 * génération de contenu et le routage anti-cannibalisation des audits selon
 * que le prospect a déjà lancé un projet IA ou non.
 */
export const BY_MATURITY = (m: NonNullable<KeywordSeed["maturite_cible"]>) =>
  ALL_KEYWORD_SEEDS.filter((s) => s.maturite_cible === m);

/**
 * Filtre par format pédagogique (ponctuel/recurrent/transverse) — routage
 * anti-cannibalisation des clusters formation (one-shot vs accompagnement
 * récurrent ne partagent jamais d'urlCible).
 */
export const BY_FORMATION_FORMAT = (fmt: NonNullable<KeywordSeed["formationFormat"]>) =>
  ALL_KEYWORD_SEEDS.filter((s) => s.formationFormat === fmt);

/**
 * Filtre par paradigme web/SaaS (augmentation/native/transverse) — routage
 * anti-cannibalisation des clusters sites/saas (greffe sur existant vs build
 * IA-native ne partagent jamais d'urlCible).
 */
export const BY_SITE_PROJECT_TYPE = (t: NonNullable<KeywordSeed["siteProjectType"]>) =>
  ALL_KEYWORD_SEEDS.filter((s) => s.siteProjectType === t);
