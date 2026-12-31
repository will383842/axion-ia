/**
 * Content Generator — 12 generators Phase 8 (Sprint v7 commit 2/4).
 *
 * Pattern strict : chaque generator = 1 const config + 1 export Generator
 * appelant `runV7Phase8Pipeline(input, config)`. Toutes les configs sont
 * regroupées dans ce fichier pour minimiser la surface code (12 files
 * séparés serait du bruit pour des configs déclaratives).
 *
 * Productionisation par type prévue Sessions 7+ : KB retrieve sectoriel
 * dédié, prompt templates affinés, validations métier spécifiques (ex:
 * calculator_roi → schema InteractiveContent JSON-LD, glossary_term →
 * schema DefinedTerm, etc.).
 */

import { FORMULE_SUR_DEVIS } from "../brand/consigne-prix";
import { REGLE_TITRES_PROMPT } from "../shared/titre-unique";
import { avecConsignesLecteur } from "./consignes-lecteur";
import type { ContentType } from "../../../../prisma/generated/client";
import type { Generator, GeneratorBaseInput, GeneratorOutput } from "./types";
import { runV7Phase8Pipeline, type V7Phase8GeneratorConfig } from "./v7-phase8-shared";
import { INTERVENTION_TIERS, getTierById, formatPricePublic } from "@/content/pricing";

// Libellé prix de la formation d'une journée pour les CTA, dérivé de la SSOT (pricing.ts).
// R7 (08/11/2026) : passe par l'interrupteur des prix publics → « Sur devis » tant que
// seuls les montants de la Journée IA sont affichables (avant : montant brut injecté).
const FORMATION_JOUR_CTA_PRICE = formatPricePublic(
  getTierById(INTERVENTION_TIERS, "formation-generale-1j"),
  "fr",
);

// Doctrine commune partagée par les 12 (rappel doctrine Manon brand-voice
// + AI Act art. 50 disclosure + interdiction superlatifs marketing creux).
const DOCTRINE_COMMUNE = `Tu rédiges pour Axion-IA.com (article signé Williams Jullin ; aucun prénom de persona dans le texte).
Axion-IA.com transforme l'entreprise ; l'IA est le moyen. Doctrine v2.5 stricte :
- Exemples chiffrés présentés comme des simulations ; tarifs SSOT uniquement
- Anti-doorway HCU 2024 : angle unique par contenu
- Mots bannis : "révolutionner", "disruptif", "game-changer", "innovation", "transformation digitale"
- FR uniquement (FR-FR + x-default)
${REGLE_TITRES_PROMPT}
- metaDescription OBLIGATOIREMENT 140 à 160 chars (jamais sous 140 : développe jusqu'à la fourchette), phrase complète bénéfice clair
- directAnswer (quand demandé) OBLIGATOIREMENT 40 à 60 mots, jamais sous 40`;

/**
 * F147 — portée de la consigne « contenu utile » des 7 types qui n'en portaient pas, appliquée
 * seulement guide allumé. Comparatifs, classements, pas-à-pas et cas : « corps » (tableau + calcul
 * en heures). Définition de glossaire et calculateur : « questions » (format court, sans tableau
 * ni calcul obligatoires).
 */
export const PORTEE_CONTENU_UTILE_GUIDE: Readonly<Record<string, "corps" | "questions">> = {
  vs_comparator: "corps",
  alternative_to: "corps",
  top_x_in_y: "corps",
  best_for_x_in_y: "corps",
  calculator_roi: "questions",
  glossary_term: "questions",
  case_study_local: "corps",
};

function buildConfig(
  slug: string,
  label: string,
  focus: string,
  ctaHref: string,
  ctaLabel: string,
  systemAdditional: string = "",
  consigneContenuUtile?: V7Phase8GeneratorConfig["consigneContenuUtile"],
): V7Phase8GeneratorConfig {
  return {
    contentTypeSlug: slug,
    humanLabel: label,
    systemPromptOverride: avecConsignesLecteur(`${DOCTRINE_COMMUNE}\n\n${systemAdditional}`),
    userPromptFocusSection: focus,
    recommendedCtaHref: ctaHref,
    recommendedCtaLabel: ctaLabel,
    ...(consigneContenuUtile ? { consigneContenuUtile } : {}),
    ...(!consigneContenuUtile && PORTEE_CONTENU_UTILE_GUIDE[slug]
      ? { consigneContenuUtileGuide: PORTEE_CONTENU_UTILE_GUIDE[slug] }
      : {}),
  };
}

// ─── 12 configs déclaratives ─────────────────────────────────────────────────

const LONG_TAIL_KEYWORD_CONFIG = buildConfig(
  "long_tail_keyword",
  "Article long-tail SEO",
  `## Focus LONG-TAIL KEYWORD
Cible une requête longue (4-7 mots) avec intent informationnel ou commercial.
Body : 1200-1800 mots, structure H2/H3 logique. FAQ × 6 répond aux variations
de la requête. CTA final : offre Axion-IA « ${FORMULE_SUR_DEVIS} » (aucun montant).`,
  "/audit",
  "Demander un audit IA",
  "",
  "corps",
);

const PAIN_POINT_SOLUTION_CONFIG = buildConfig(
  "pain_point_solution",
  "Problème métier et solution IA",
  `## Focus PAIN POINT → SOLUTION
Story arc : présente un pain point métier concret (avec data sectorielle),
puis la solution IA pas-à-pas. Exemple chiffré présenté comme une simulation, hypothèses visibles (taille, heures, coût horaire), jamais présenté comme un client réel. FAQ × 8.`,
  "/formations",
  `Réserver une formation · ${FORMATION_JOUR_CTA_PRICE}`,
  "",
  "corps",
);

const VS_COMPARATOR_CONFIG = buildConfig(
  "vs_comparator",
  "Comparatif d'approches (sans marque)",
  `## Focus VS COMPARATOR — comparaison d'APPROCHES, JAMAIS de marque nommée
Compare l'approche « accompagnement par Axion-IA.com » à des
CATÉGORIES d'alternatives GÉNÉRIQUES — jamais une entreprise/marque/produit réel :
équipe interne, solution SaaS générique, agence web classique, freelance IA,
grand cabinet de conseil généraliste. Sur 6-8 critères (méthodologie, transparence
tarifaire, dépendance/lock-in, support FR, autonomie des équipes, ROI mesuré).
INTERDIT ABSOLU de citer un nom de marque, produit, outil ou société tierce réelle
(zéro invention, zéro risque de publicité comparative). Ton analytique factuel,
sans dénigrement. <table> récapitulatif OBLIGATOIRE (Featured Snippet 2026).
Verdict final nuancé.`,
  "/audit",
  "Comparer avec un audit IA",
);

const ALTERNATIVE_TO_CONFIG = buildConfig(
  "alternative_to",
  "Alternatives par catégorie (sans marque)",
  `## Focus ALTERNATIVE TO — alternatives par CATÉGORIE, JAMAIS de marque nommée
Présente 4-5 CATÉGORIES d'alternatives GÉNÉRIQUES pour adresser le besoin IA —
jamais un outil/produit/société réel : faire soi-même en interne, adopter un SaaS
généraliste, passer par une agence web, recruter un profil IA, mandater un grand
cabinet généraliste. L'approche d'Axion-IA.com est présentée parmi les autres,
à sa place logique, sans la classer première, avec ses forces ET ses limites dites
honnêtement ; chaque catégorie avec forces/limites neutres. INTERDIT
ABSOLU de nommer une marque, un produit, un outil ou une société tierce réelle
(zéro invention, zéro risque juridique). <table> récapitulatif comparatif
OBLIGATOIRE (catégories × critères — intent commercial, Featured Snippet 2026).
FAQ × 6. CTA audit personnalisé.`,
  "/audit",
  "Faire un audit IA personnalisé",
);

const TOP_X_IN_Y_CONFIG = buildConfig(
  "top_x_in_y",
  "Top X dans Y (secteur)",
  `## Focus TOP X IN Y
Liste numérotée 10 éléments (outils IA, agences IA, cas d'usage, etc.) dans
le contexte Y (secteur métier ; une ville seulement si la page est locale). Un nombre
reste permis dans le H1 (« 7 tâches que… »), sans « Top 10 ». Critères clairs en intro.
<table> récapitulatif OBLIGATOIRE (les 10 éléments × critères — intent
commercial, Featured Snippet 2026). Axion-IA en position raisonnable (pas
systématique #1). FAQ × 6.`,
  "/audit",
  "Découvrir Axion-IA",
);

const HOW_TO_X_IN_Y_CONFIG = buildConfig(
  "how_to_x_in_y",
  "How-to localisé",
  `## Focus HOW TO X IN Y
Tutoriel pas-à-pas (5-8 étapes) pour réaliser X dans le contexte Y (secteur ou métier ; une ville seulement si la page est locale).
Chaque étape = une section <h2>Étape 1 : verbe d'action…</h2> (puis Étape 2, Étape 3…) + paragraphe
court + tip pratique ; ces intertitres d'étape remplacent, pour elles, la règle des titres en question. FAQ × 8. Mention
intervention Axion-IA en alternative pro.`,
  // GEO-081 — était `/interventions/essentielle`, qui enchaînait DEUX
  // redirections (301 vers la variante préfixée, puis 308 vers `/formations`).
  // On recommande directement la destination finale.
  "/formations",
  `Faire faire par Axion-IA · ${FORMATION_JOUR_CTA_PRICE}`,
  "",
  "corps",
);

const BEST_FOR_X_IN_Y_CONFIG = buildConfig(
  "best_for_x_in_y",
  "Recommandation ciblée audience",
  `## Focus RECOMMANDATION CIBLÉE
Recommandation ciblée audience, formulée en français : « [solution] pour [audience] »,
sans calque anglais.
3-5 options avec critères match, pricing, fit-score Axion-IA. FAQ × 6.`,
  "/audit",
  "Audit IA personnalisé",
);

const CALCULATOR_ROI_CONFIG = buildConfig(
  "calculator_roi",
  "Calculateur ROI IA",
  `## Focus CALCULATOR ROI
Page explique méthodologie de calcul ROI IA pour un use case (gain temps ×
salaire moyen × volume mensuel - coût IA). La méthode se déroule en sections <h2>Étape 1 : verbe
d'action…</h2> (puis Étape 2, Étape 3…, 3 au moins) ; ces intertitres remplacent, pour elles, la
règle des titres en question. Tableau de 3-5 scenarios. FAQ × 6
sur l'interprétation. Renvoie le lecteur vers les outils réels du site, avec un lien interne
vers /fr/simulateur (simulateur) et /fr/roi (page ROI). N'annonce AUCUN outil à venir
et ne mentionne aucun calendrier ni jargon interne.`,
  "/audit",
  "Demander un audit ROI précis",
);

const GLOSSARY_TERM_CONFIG = buildConfig(
  "glossary_term",
  "Terme glossaire IA",
  `## Focus GLOSSARY TERM
Définition complète d'un terme IA professionnel (300-500 mots) : définition
courte (50 mots), définition étendue, exemple concret, related terms (3-5
liens internes), FAQ × 5 à 8.`,
  "/audit",
  "Audit IA pour votre entreprise",
);

const WHAT_IS_X_CONFIG = buildConfig(
  "what_is_x",
  "Qu'est-ce que X (définition)",
  `## Focus WHAT IS X
Réponse à "Qu'est-ce que X ?" (intent informationnel pur). Direct answer
40-60 mots citable LLMs. Body 800-1200 mots structuré. FAQ × 6 variations
de la question. CTA discret en fin.`,
  "/audit",
  "En savoir plus avec Axion-IA",
  "",
  "corps",
);

const FAQ_GEO_CONFIG = buildConfig(
  "faq_geo",
  "FAQ géolocalisée",
  `## Focus FAQ GEO
8-10 questions/réponses ciblées sur un topic IA × un contexte métier (la ville n'est nommée que pour les pages locales).
Speakable JSON-LD émis par template render. Réponses 80-150 mots chacune.
Pas de body long, juste FAQ.`,
  "/appel",
  "Réserver un appel",
  "",
  "questions",
);

const CASE_STUDY_LOCAL_CONFIG = buildConfig(
  "case_study_local",
  "Démarche concrète par secteur",
  `## Focus DÉMARCHE CONCRÈTE (guide d'expert par secteur et par taille d'entreprise)
Écris un guide d'expert pour une entreprise de CE secteur et de CETTE taille : comment
y introduire l'IA, pas à pas. 1 500 mots au moins, structure H2/H3 claire.
À traiter, dans cet ordre :
- les usages de l'IA à lancer, classés dans l'ordre où les engager, avec la raison de l'ordre ;
- les outils, par leur nom réel (éditeurs et produits existants), avec ce que chacun fait ;
- les étapes détaillées de mise en œuvre, avec un point de contrôle à la fin de chaque étape ;
- les pièges et les erreurs fréquentes, et comment les éviter ;
- les délais et les budgets, uniquement en fourchettes ET avec leur source citée ;
- des cas réels PUBLICS (étude, rapport, publication d'éditeur, INSEE, CCI, DARES, data.gouv),
  chacun cité avec sa source et un lien.
Règles strictes :
- AUCUN témoignage, aucune citation attribuée à un dirigeant, un directeur ou un client ;
- AUCUN client inventé, aucune entreprise fictive, aucun nom de ville collé comme faux client ;
- aucun pourcentage, durée ou montant sans source citée dans la même section ;
- au moins 4 sources réelles distinctes, citées dans le texte, chacune avec un lien <a href> ;
- pas de bandeau « exemple fictif » : le texte est un guide, pas une histoire ;
- remplis la fiche contexte : secteur, taille d'entreprise, durée type, outils, étapes.
FAQ × 5 à 8 sur la reproductibilité dans d'autres secteurs ou d'autres tailles.`,
  "/audit",
  "Auditer votre situation",
);

// ─── 12 generators ───────────────────────────────────────────────────────────

const makeGenerator = (contentTypeSlug: string, config: V7Phase8GeneratorConfig): Generator => ({
  contentType: contentTypeSlug as ContentType,
  async generate(input: GeneratorBaseInput): Promise<GeneratorOutput> {
    return runV7Phase8Pipeline(input, config);
  },
});

export const longTailKeywordGenerator = makeGenerator(
  "long_tail_keyword",
  LONG_TAIL_KEYWORD_CONFIG,
);
export const painPointSolutionGenerator = makeGenerator(
  "pain_point_solution",
  PAIN_POINT_SOLUTION_CONFIG,
);
export const vsComparatorGenerator = makeGenerator("vs_comparator", VS_COMPARATOR_CONFIG);
export const alternativeToGenerator = makeGenerator("alternative_to", ALTERNATIVE_TO_CONFIG);
export const topXInYGenerator = makeGenerator("top_x_in_y", TOP_X_IN_Y_CONFIG);
export const howToXInYGenerator = makeGenerator("how_to_x_in_y", HOW_TO_X_IN_Y_CONFIG);
export const bestForXInYGenerator = makeGenerator("best_for_x_in_y", BEST_FOR_X_IN_Y_CONFIG);
export const calculatorRoiGenerator = makeGenerator("calculator_roi", CALCULATOR_ROI_CONFIG);
export const glossaryTermGenerator = makeGenerator("glossary_term", GLOSSARY_TERM_CONFIG);
export const whatIsXGenerator = makeGenerator("what_is_x", WHAT_IS_X_CONFIG);
export const faqGeoGenerator = makeGenerator("faq_geo", FAQ_GEO_CONFIG);
export const caseStudyLocalGenerator = makeGenerator("case_study_local", CASE_STUDY_LOCAL_CONFIG);

/** Exposé pour les tests de garde (registre « contenu utile » par type). */
export const CONFIGS_PHASE8_POUR_TEST: Readonly<Record<string, V7Phase8GeneratorConfig>> = {
  long_tail_keyword: LONG_TAIL_KEYWORD_CONFIG,
  pain_point_solution: PAIN_POINT_SOLUTION_CONFIG,
  vs_comparator: VS_COMPARATOR_CONFIG,
  alternative_to: ALTERNATIVE_TO_CONFIG,
  top_x_in_y: TOP_X_IN_Y_CONFIG,
  how_to_x_in_y: HOW_TO_X_IN_Y_CONFIG,
  best_for_x_in_y: BEST_FOR_X_IN_Y_CONFIG,
  calculator_roi: CALCULATOR_ROI_CONFIG,
  glossary_term: GLOSSARY_TERM_CONFIG,
  what_is_x: WHAT_IS_X_CONFIG,
  faq_geo: FAQ_GEO_CONFIG,
  case_study_local: CASE_STUDY_LOCAL_CONFIG,
};

/** Exposé pour les tests de garde (consigne calculator_roi). */
export const calculatorRoiConfigForTest = CALCULATOR_ROI_CONFIG;

export const V7_PHASE8_CONTENT_TYPE_SLUGS = [
  "long_tail_keyword",
  "pain_point_solution",
  "vs_comparator",
  "alternative_to",
  "top_x_in_y",
  "how_to_x_in_y",
  "best_for_x_in_y",
  "calculator_roi",
  "glossary_term",
  "what_is_x",
  "faq_geo",
  "case_study_local",
] as const;
