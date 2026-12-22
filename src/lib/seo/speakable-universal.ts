/**
 * AEO 2026 — Speakable universel (Sprint v7 Phase 11).
 *
 * SpeakableSpecification est un schema.org property qui marque les sections
 * d'une page comme "lisibles à voix haute" par les assistants vocaux + IA
 * conversationnelles (Google Assistant, Alexa, Siri, ChatGPT voice mode,
 * Claude voice mode).
 *
 * Pattern existant projet : `buildFaqSpeakableJsonLd` (src/lib/seo.ts ligne 708)
 * émet un FAQPage avec Speakable. Mais Speakable doit aussi pouvoir être
 * injecté dans WebPage, Article, Service, etc. (pas que FAQPage).
 *
 * Ce module expose des helpers réutilisables pour ajouter Speakable à tout
 * schema page-level :
 *   - buildSpeakableSpecification(cssSelectors | xpath) → propriété brute
 *   - injectSpeakableInto(schemaObj, selectors) → spread propriété sur schema
 *   - DEFAULT_SPEAKABLE_SELECTORS : les deux sélecteurs que les pages rendent vraiment
 *     (`#hero-heading` = le H1, `[data-en-bref]` = le bloc « En bref »)
 */

interface SpeakableSpec {
  readonly "@type": "SpeakableSpecification";
  readonly cssSelector?: ReadonlyArray<string>;
  readonly xpath?: ReadonlyArray<string>;
}

/**
 * Sélecteurs CSS par défaut Axion-IA.com : le titre de la page et sa réponse directe.
 *
 * Audit SEO/GEO du 22/12/2026 (S9) : le défaut portait cinq sélecteurs hérités qui ne désignaient
 * plus rien sur les pages 2027 (`[itemprop="text"]`, `.speakable`, `.direct-answer`,
 * `#axion-direct-answer`, `[data-answer]`), et `h1`. Un `speakable` ne déclare que ce que la page
 * rend (norme, point « chaque sélecteur existe ») : restent les deux sélecteurs vivants. Une page
 * qui a d'autres zones à lire les passe explicitement (`selectors`).
 */
export const DEFAULT_SPEAKABLE_SELECTORS: ReadonlyArray<string> = [
  "#hero-heading",
  "[data-en-bref]",
];

/**
 * Sélecteurs des pages d'AVANT la refonte 2027 : l'ancien défaut, au caractère près. Leur balisage
 * rend ces cibles (`h1`, `.direct-answer`, `#axion-direct-answer`, `[data-answer]`…) et ne porte ni
 * `#hero-heading` ni `[data-en-bref]`. Chaque ancienne page le passe donc explicitement : son
 * JSON-LD ne change pas d'un caractère quand le défaut est réduit. À ne JAMAIS passer depuis un
 * dossier `_v2027` (verrouillé par `speakable-universal.spec.ts`).
 */
export const SELECTEURS_SPEAKABLE_ANCIENNES_PAGES: ReadonlyArray<string> = [
  "h1",
  '[itemprop="text"]',
  ".speakable",
  ".direct-answer",
  // Pages éditoriales (villes, hubs) : la réponse directe porte l'id
  // `#axion-direct-answer` et/ou `[data-answer]` (pas la classe .direct-answer,
  // réservée au content-gen).
  "#axion-direct-answer",
  "[data-answer]",
];

/**
 * Build SpeakableSpecification réutilisable pour injection dans tout schema
 * page-level (WebPage, Article, FAQPage, Service…).
 *
 * @param selectors CSS selectors. Default = DEFAULT_SPEAKABLE_SELECTORS.
 * @param xpath Alternative ou complément XPath (rarement utilisé).
 */
export function buildSpeakableSpecification(opts?: {
  selectors?: ReadonlyArray<string>;
  xpath?: ReadonlyArray<string>;
}): SpeakableSpec {
  const selectors = opts?.selectors ?? DEFAULT_SPEAKABLE_SELECTORS;
  return {
    "@type": "SpeakableSpecification",
    cssSelector: selectors,
    ...(opts?.xpath && opts.xpath.length > 0 ? { xpath: opts.xpath } : {}),
  };
}

/**
 * Inject la propriété `speakable` dans tout schema page-level.
 * Idempotent : ne réécrase pas si déjà présente.
 */
export function injectSpeakableInto<T extends Record<string, unknown>>(
  schema: T,
  selectors?: ReadonlyArray<string>,
): T & { speakable: SpeakableSpec } {
  if ("speakable" in schema && schema["speakable"] != null) {
    return schema as T & { speakable: SpeakableSpec };
  }
  return {
    ...schema,
    speakable: buildSpeakableSpecification(selectors ? { selectors } : undefined),
  };
}

/**
 * Helper "ALL-IN" : enrobe un schema page-level (Article/WebPage/Service)
 * avec Speakable universel + valide les selectors non-vides.
 *
 * Si selectors === [] → retourne le schema tel-quel (no-op safe).
 */
export function withUniversalSpeakable<T extends Record<string, unknown>>(
  schema: T,
  selectors: ReadonlyArray<string> = DEFAULT_SPEAKABLE_SELECTORS,
): T | (T & { speakable: SpeakableSpec }) {
  if (selectors.length === 0) return schema;
  return injectSpeakableInto(schema, selectors);
}
