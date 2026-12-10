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

/** Sujet de l'image utilisable comme alt : légende ou premier mot-clé, jamais en anglais. */
function sujetDeLImage(
  sujet: { caption?: string | null; motsCles?: readonly string[] | null } | undefined,
  locale: "fr" | "en",
): string | null {
  const candidats = [sujet?.caption, ...(sujet?.motsCles ?? [])]
    .map((t) => (t ?? "").trim())
    .filter((t) => t.length >= 8);
  for (const c of candidats) {
    if (locale === "fr" && altEstAnglais(c)) continue;
    return c.length > 125 ? `${c.slice(0, 124).trimEnd()}…` : c;
  }
  return null;
}

/**
 * Alt à servir. Source vide (ou anglaise sur une page FR) ⇒ description tirée du sujet
 * de l'image quand il existe (`caption`, mots-clés), « Illustration : <titre> » en tout
 * dernier recours seulement.
 */
export function altImagePourLocale(
  alt: string | null | undefined,
  titre: string,
  locale: "fr" | "en",
  sujet?: { caption?: string | null; motsCles?: readonly string[] | null },
): string {
  const a = (alt ?? "").trim();
  const repli = () => {
    const s = sujetDeLImage(sujet, locale);
    if (s) return s;
    return locale === "fr" ? `Illustration : ${titre}` : `Illustration: ${titre}`;
  };
  if (!a) return repli();
  if (locale === "fr" && altEstAnglais(a)) return repli();
  return a;
}
