/**
 * Types de contenu régénérables en place (module pur, sans import : partagé par l'action de
 * régénération et la règle `articleRegenerable`, sans import circulaire).
 */

// Types à générateur direct (aligné sur enqueueDirectGen / generators/index.ts).
// `landing_ville` exclu (CLI-only, hors REGISTRY) → pas régénérable par cette voie.
export const REGENERABLE_CONTENT_TYPES: ReadonlySet<string> = new Set<string>([
  "blog_article",
  "blog_from_rss",
  "blog_from_keywords",
  "blog_from_title",
  "comparison",
  "guide_pilier",
  "qa_derived",
  "faq_standalone",
  "barometer_insight",
]);
