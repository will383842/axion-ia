/**
 * Alt / légende d'image en français quand la source est en anglais (audit 2026-12).
 *
 * Les alts des photos Unsplash hotlinkées viennent de l'API (anglais). Sur une page
 * FR, ils polluaient `alt` et `ImageObject.caption`. Détection volontairement simple
 * (mots-outils anglais) : en cas de doute on garde l'alt, jamais de traduction inventée.
 */
const MOTS_EN = new Set([
  "a",
  "an",
  "the",
  "of",
  "on",
  "in",
  "at",
  "with",
  "and",
  "for",
  "to",
  "is",
  "are",
  "man",
  "woman",
  "person",
  "people",
  "using",
  "sitting",
  "standing",
  "holding",
  "working",
  "laptop",
  "computer",
  "desk",
  "office",
  "table",
  "group",
  "looking",
  "his",
  "her",
  "their",
]);
/**
 * Lexique d'appoint : mots anglais sans équivalent graphique en français, qui trahissent
 * un alt court (« robot hand »). Jamais un terme admis en français (machine learning, business,
 * team building, data… restent hors liste).
 */
const LEXIQUE_EN = new Set([
  "hand",
  "hands",
  "background",
  "concept",
  "smiling",
  "wooden",
  "screen",
  "phone",
  "technology",
  "robotic",
  "futuristic",
  "artificial",
  "glowing",
  "brain",
  "chart",
  "blue",
  "close-up",
  "closeup",
]);
const MOTS_FR = new Set([
  "le",
  "la",
  "les",
  "un",
  "une",
  "des",
  "du",
  "de",
  "et",
  "en",
  "sur",
  "avec",
  "pour",
  "dans",
  "au",
  "aux",
  "homme",
  "femme",
  "personne",
  "bureau",
  "ordinateur",
  "équipe",
]);

export function altEstAnglais(alt: string): boolean {
  const mots = alt.toLowerCase().match(/[a-zà-ÿ']+/g) ?? [];
  if (mots.length < 2) return false;
  const outils = mots.filter((m) => MOTS_EN.has(m)).length;
  const lexique = mots.filter((m) => LEXIQUE_EN.has(m)).length;
  const fr = mots.filter((m) => MOTS_FR.has(m)).length;
  // Lexique : un seul mot anglais suffit, à condition qu'aucun mot-outil français ne le contredise.
  if (lexique >= 1 && fr === 0) return true;
  if (mots.length < 3) return false;
  const en = outils + lexique;
  return en >= 2 && en > fr;
}

/** Alt à l'affichage FR : un alt anglais devient « Illustration : <titre> » ; null/vide inchangé. */
export function altFrOuNull(alt: string | null | undefined, titre: string): string | null {
  if (alt == null) return null;
  const a = alt.trim();
  if (a && altEstAnglais(a)) return `Illustration : ${titre}`;
  return alt;
}

/** Alt à servir : FR + source anglaise ⇒ « Illustration : <titre de l'article> ». */
export function altImagePourLocale(
  alt: string | null | undefined,
  titre: string,
  locale: "fr" | "en",
): string {
  const a = (alt ?? "").trim();
  if (!a) return locale === "fr" ? `Illustration : ${titre}` : `Illustration: ${titre}`;
  if (locale === "fr" && altEstAnglais(a)) return `Illustration : ${titre}`;
  return a;
}
