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
 * team building, data… restent hors liste). Aucun mot qui existe aussi en français ou qui
 * nomme un produit (« concept », « blue » de Blue Prism…).
 */
const LEXIQUE_EN = new Set([
  "hand",
  "hands",
  "background",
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
  "à",
  "par",
  "sans",
  "chez",
  "ou",
  "ce",
  "nos",
  "notre",
  "votre",
  "vos",
]);
const LETTRE_ACCENTUEE_FR = /[àâäçéèêëîïôöùûüÿœæ]/;
/** Élision française (d', l', qu', n', s'), apostrophe droite ou typographique. */
const ELISION_FR = /(?:^|[^a-zà-ÿ])(?:d|l|qu|n|s)['’](?=[a-zà-ÿ])/;

export function altEstAnglais(alt: string): boolean {
  const bas = alt.toLowerCase();
  const mots = bas.match(/[a-zà-ÿ]+(?:-[a-zà-ÿ]+)*/g) ?? [];
  const marqueFr = LETTRE_ACCENTUEE_FR.test(bas) || ELISION_FR.test(bas);
  if (mots.length < 2) return false;
  const outils = mots.filter((m) => MOTS_EN.has(m)).length;
  const lexique = mots.filter((m) => LEXIQUE_EN.has(m)).length;
  const fr = mots.filter((m) => MOTS_FR.has(m)).length;
  // Lexique : un seul mot anglais suffit, sauf mot-outil français, lettre accentuée ou élision.
  if (lexique >= 1 && fr === 0 && !marqueFr) return true;
  if (mots.length < 3) return false;
  const en = outils + lexique;
  return en >= 2 && en > fr;
}

/**
 * Refus strict à la réception d'une image (API) : seulement une vraie phrase anglaise, sans le
 * lexique d'appoint, pour ne pas refuser un nom de produit (« Smart phone Axion »).
 */
export function phraseEstAnglaise(texte: string): boolean {
  const mots = texte.toLowerCase().match(/[a-zà-ÿ']+/g) ?? [];
  if (mots.length < 3) return false;
  const en = mots.filter((m) => MOTS_EN.has(m)).length;
  const fr = mots.filter((m) => MOTS_FR.has(m)).length;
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

/** Mots vides qui ne prouvent aucun rapport de sujet entre un alt et un titre. */
const MOTS_VIDES_ALT = new Set([
  ...MOTS_FR,
  ...MOTS_EN,
  "ses",
  "son",
  "sa",
  "qui",
  "que",
  "est",
  "sont",
  "mots",
  "portant",
  "lettres",
  "brillent",
  "lumiere",
  "lumière",
  "sous",
  "entre",
  "vers",
  "plus",
  "moins",
  "comment",
  "quelle",
  "quel",
  "quelles",
  "quels",
]);

/** Radical grossier (5 lettres, sans accent) : « appels » et « appel » se rejoignent. */
function radicalAlt(mot: string): string {
  return mot
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .slice(0, 5);
}

function radicauxAlt(texte: string): Set<string> {
  const mots = texte.toLowerCase().match(/[a-zà-ÿ]{4,}/g) ?? [];
  return new Set(mots.filter((m) => !MOTS_VIDES_ALT.has(m)).map(radicalAlt));
}

/**
 * Alt d'une image d'ARTICLE (hero, JSON-LD, cartes) : une description en français qui a un
 * rapport avec le sujet de l'article.
 *
 * L'alt d'une photo vient de l'API de la banque d'images (description brute de l'image, parfois
 * traduite) : « Panneau rouge portant les mots « téléphone public » » sur un article d'appels
 * d'offres décrit la photo, pas l'article. Sans mot de contenu commun avec le titre, on ne le
 * retient pas et l'alt devient « Illustration : <titre> » (même repli qu'un alt anglais ou vide).
 * Le texte stocké en base n'est jamais modifié : tout se décide au rendu.
 */
export function altImageArticle(
  alt: string | null | undefined,
  titre: string,
  locale: "fr" | "en",
): string {
  const retenu = altImagePourLocale(alt, titre, locale);
  const a = (alt ?? "").trim();
  if (!a || retenu !== a) return retenu;
  if (locale !== "fr") return retenu;
  const radicauxTitre = radicauxAlt(titre);
  if (radicauxTitre.size === 0) return retenu;
  // Un seul mot en commun ne prouve rien (« public » relie « téléphone public » à « appels d'offres
  // publics ») : deux mots de contenu, ou un seul quand le titre n'en a que deux ou moins.
  let communs = 0;
  for (const r of radicauxAlt(a)) if (radicauxTitre.has(r)) communs++;
  const requis = radicauxTitre.size <= 2 ? 1 : 2;
  return communs >= requis ? retenu : `Illustration : ${titre}`;
}
