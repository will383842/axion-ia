/** Extraction des nombres d'un texte (contrat de faits : R3, R4, R6, R7). Module pur. */

const RE_NOMBRE =
  /(?<![\p{L}\p{N}])(\d{1,3}(?:[  .]\d{3})+|\d+)(?:,(\d+))?(\s?(?:%|€|k€|m€|millions?|milliards?))?(?![\p{L}\p{N}])/giu;

export interface NombreTrouve {
  readonly cle: string;
  readonly valeur: number;
  readonly notable: boolean;
  readonly annee: boolean;
  readonly minutes: boolean;
}

export function nombresDe(texte: string): NombreTrouve[] {
  return nombresSitues(texte).map(({ position: _position, ...nombre }) => nombre);
}

/** Comme `nombresDe`, avec la position de chaque nombre dans le texte normalisé (NFKC). */
export function nombresSitues(texte: string): (NombreTrouve & { readonly position: number })[] {
  const sortie: (NombreTrouve & { position: number })[] = [];
  // Chiffres non ASCII (pleine chasse, arabes-indiens, fractions) : NFKC, puis tout \p{Nd} restant
  // devient un nombre inconnu du dossier (échec fermé), jamais un chiffre ignoré.
  texte = texte.normalize("NFKC").replace(/(?![0-9])\p{Nd}/gu, "9");
  for (const m of texte.matchAll(RE_NOMBRE)) {
    const entier = (m[1] ?? "").replace(/[  .]/g, "");
    const dec = m[2];
    const unite = (m[3] ?? "").replace(/\s/g, "").toLowerCase();
    const valeur = Number(dec ? `${entier}.${dec}` : entier);
    const apres = texte.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 12);
    const suivant = texte.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 16);
    const suivant40 = texte.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 60);
    const avant = texte.slice(Math.max(0, (m.index ?? 0) - 8), m.index ?? 0);
    // « 8 PME sur 10 », « 3 fois », « 6 heures » : des statistiques, même sous 11.
    const statistique =
      /^[^.!?\d]{0,40}\bsur\s+(?:\d|dix|cent)/i.test(suivant40) ||
      /^\s*(?:sur\s+\d|fois|heures?|jours?|semaines?|mois|ans|salari|personnes?|collaborateurs?|employ|clients?|entreprises?|pme|tpe)/i.test(
        suivant,
      ) ||
      /\bsur\s*$/i.test(avant);
    sortie.push({
      position: m.index ?? 0,
      cle: `${dec ? `${entier}.${dec}` : entier}${unite}`,
      valeur,
      notable: unite !== "" || dec !== undefined || valeur > 10 || statistique,
      annee: unite === "" && dec === undefined && valeur >= 1900 && valeur <= 2100,
      minutes: /^\s*minutes?/i.test(apres),
    });
  }
  // Statistiques écrites en lettres : « huit PME sur dix », « la moitié », « 12 pour cent ».
  for (const m of texte.matchAll(RE_LETTRES)) {
    sortie.push({
      position: m.index ?? 0,
      cle: `txt:${m[0].toLowerCase().replace(/\s+/g, " ").trim()}`,
      valeur: 0,
      notable: true,
      annee: false,
      minutes: false,
    });
  }
  return sortie;
}

const MOTS_NOMBRE =
  "deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille";
const UNITES_STAT =
  "fois|heures?|jours?|semaines?|mois|ans|salari\\p{L}*|pme|tpe|entreprises?|clients?|collaborateurs?|millions?|milliards?|pour cent";
// Nombre composé : « vingt-cinq », « soixante-dix », « vingt et un » : jamais réduit à son dernier mot.
const NB_LETTRES = `(?:${MOTS_NOMBRE})(?:(?:-|\\s+et\\s+|\\s+)(?:${MOTS_NOMBRE}|un|une))*`;
const RE_LETTRES = new RegExp(
  `(?<![\\p{L}-])(?:(?:un|une|${NB_LETTRES})\\s+[^.!?\\d]{0,40}?\\bsur\\s+(?:${NB_LETTRES}|\\d+)|(?:${NB_LETTRES})(?:\\s+(?:${UNITES_STAT})|\\s*%)|la moitié|un tiers|deux tiers|un quart|trois quarts|\\d+\\s*pour cent)(?![\\p{L}])`,
  "giu",
);

// ── Blocs d'hypothèses (calcul illustratif) ────────────────────────────────────────────────────
// Un exemple de calcul explicitement étiqueté « hypothèses » pose ses propres chiffres : ce ne sont
// pas des faits à sourcer. Seul ce bloc est exempté ; toute phrase hors du bloc reste contrôlée.

const RE_ETIQUETTE_HYPOTHESES =
  /^(?:[-•–—*]\s*)?(?:hypoth[èe]ses?(?:\s+(?:de\s+)?(?:calcul|travail|illustratives?))?|exemple\s+de\s+calcul|calcul\s+illustratif|exemple\s+chiffr[ée]\s+illustratif|exemple\s+illustratif|simulation\s+illustrative)(?![\p{L}\d])/iu;

const texteSegment = (h: string): string =>
  h
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Pour chaque segment HTML (découpé avant p, li, td, h2, h3), `true` s'il fait partie d'un bloc
 * d'hypothèses : le segment qui porte l'étiquette EN TÊTE, puis les éléments de liste ou de tableau
 * qui le suivent (et, si l'étiquette est un titre, le seul paragraphe qui suit). Un paragraphe ou un
 * titre ordinaire referme le bloc : un chiffre factuel placé après reste contrôlé.
 */
export function marquerBlocsHypotheses(segments: ReadonlyArray<string>): boolean[] {
  let enBloc = false;
  let paragrapheAdmis = 0;
  return segments.map((seg) => {
    const balise = /^\s*<([a-z0-9]+)/i.exec(seg)?.[1]?.toLowerCase() ?? "";
    if (RE_ETIQUETTE_HYPOTHESES.test(texteSegment(seg))) {
      enBloc = true;
      paragrapheAdmis = balise === "h2" || balise === "h3" ? 1 : 0;
      return true;
    }
    if (enBloc && (balise === "li" || balise === "td")) return true;
    if (enBloc && balise === "p" && paragrapheAdmis > 0) {
      paragrapheAdmis = 0;
      return true;
    }
    if (balise === "p" || balise === "h2" || balise === "h3") enBloc = false;
    return false;
  });
}

// ── Contrôle d'une affirmation contre un extrait ───────────────────────────────────────────────

/**
 * Nombres notables et années de l'affirmation qui ne figurent pas dans l'extrait (même valeur et
 * même unité). Une année de publication admise n'est pas comptée.
 */
export function nombresAbsentsDeLExtrait(
  affirmation: string,
  extrait: string,
  anneesAdmises: ReadonlySet<number>,
): NombreTrouve[] {
  const dansExtrait = new Set(nombresDe(extrait).map((n) => n.cle));
  return nombresDe(affirmation).filter(
    (n) =>
      (n.notable || n.annee) &&
      !dansExtrait.has(n.cle) &&
      !(n.annee && anneesAdmises.has(n.valeur)),
  );
}
