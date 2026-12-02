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
  if (mots.length < 3) return false;
  const en = mots.filter((m) => MOTS_EN.has(m)).length;
  const fr = mots.filter((m) => MOTS_FR.has(m)).length;
  return en >= 2 && en > fr;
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
