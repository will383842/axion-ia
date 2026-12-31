/**
 * Un fait français lu sur une page ANGLAISE : même date, même durée, même norme. Module pur. Rien ici
 * n'accepte un contenu différent : jour, mois, année, nombre et unité doivent être identiques.
 * Toutes les expressions sont bornées (aucun quantificateur imbriqué).
 */

import { MOIS_ANGLAIS, MOIS_FRANCAIS } from "./mois";
import { PAS_UNE_QUANTITE } from "./noms-de-normes";

/** Portion d'un texte déjà prouvée : ses nombres n'ont pas à figurer tels quels dans l'extrait. */
export interface Portion {
  readonly debut: number;
  readonly fin: number;
}

/** Même normalisation que `nombresSitues` : les positions correspondent. */
const enPlace = (t: string): string => t.normalize("NFKC").replace(/\s/g, " ").toLowerCase();

// ── Dates ───────────────────────────────────────────────────────────────────────────────────────

const nomsDe = (mois: ReadonlyArray<ReadonlyArray<string>>) => mois.flat().join("|");
const rangDe = (mois: ReadonlyArray<ReadonlyArray<string>>, nom: string) =>
  mois.findIndex((m) => m.includes(nom)) + 1;

interface DateLue extends Portion {
  readonly jour: number | null;
  readonly mois: number;
  readonly an: number;
}

const DATE_FR = new RegExp(
  `(?<![\\p{L}\\d])(?:(1er|\\d{1,2}) )?(${nomsDe(MOIS_FRANCAIS)})\\.? (\\d{4})(?!\\d)`,
  "gu",
);
const ORDINAL = "(?:st|nd|rd|th)?";
/** « 16 September 2026 », « 16th of September 2026 », « September 2026 ». */
const DATE_EN_JOUR_DEVANT = new RegExp(
  `(?<![\\p{L}\\d])(?:(\\d{1,2})${ORDINAL} (?:of )?)?(${nomsDe(MOIS_ANGLAIS)})(?![\\p{L}])\\.?,? (\\d{4})(?!\\d)`,
  "gu",
);
/** « September 16, 2026 », « Sept. 16th 2026 ». */
const DATE_EN_JOUR_DERRIERE = new RegExp(
  `(?<![\\p{L}])(${nomsDe(MOIS_ANGLAIS)})\\.? (\\d{1,2})${ORDINAL},? (\\d{4})(?!\\d)`,
  "gu",
);

function datesFrancaises(texte: string): DateLue[] {
  return [...texte.matchAll(DATE_FR)].map((m) => ({
    debut: m.index,
    fin: m.index + m[0].length,
    jour: m[1] === undefined ? null : Number.parseInt(m[1], 10),
    mois: rangDe(MOIS_FRANCAIS, m[2]!),
    an: Number(m[3]),
  }));
}

function datesAnglaises(texte: string): Array<Omit<DateLue, "debut" | "fin">> {
  return [
    ...[...texte.matchAll(DATE_EN_JOUR_DEVANT)].map((m) => ({
      jour: m[1] === undefined ? null : Number(m[1]),
      mois: rangDe(MOIS_ANGLAIS, m[2]!),
      an: Number(m[3]),
    })),
    ...[...texte.matchAll(DATE_EN_JOUR_DERRIERE)].map((m) => ({
      jour: Number(m[2]),
      mois: rangDe(MOIS_ANGLAIS, m[1]!),
      an: Number(m[3]),
    })),
  ];
}

/** Un mois sans jour est prouvé par une date du même mois ; un jour ne l'est que par le même jour. */
function datesProuvees(texte: string, extraits: ReadonlyArray<string>): DateLue[] {
  const lues = extraits.flatMap((x) => datesAnglaises(enPlace(x)));
  return datesFrancaises(texte).filter((d) =>
    lues.some((l) => l.an === d.an && l.mois === d.mois && (d.jour === null || l.jour === d.jour)),
  );
}

// ── Durées et nombres en lettres ────────────────────────────────────────────────────────────────

const FRANCAIS: Readonly<Record<string, number>> = {
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  onze: 11,
  douze: 12,
  vingt: 20,
  trente: 30,
  cinquante: 50,
  cent: 100,
};
const ANGLAIS: Readonly<Record<string, number>> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  twenty: 20,
  thirty: 30,
  fifty: 50,
  "one hundred": 100,
  "a hundred": 100,
  hundred: 100,
};

const UNITE_FR: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(?:ans?|années?)$/u, "year"],
  [/^mois$/u, "month"],
  [/^semaines?$/u, "week"],
  [/^jours?$/u, "day"],
  [/^heures?$/u, "hour"],
  [/^minutes?$/u, "minute"],
];

/** Début d'un nombre ENTIER : ni la fin d'un composé (« vingt-cinq »), ni celle de « 2,3 » ou « 2 500 ». */
const DEBUT_FR =
  "(?<![\\p{L}\\d]|\\d[ .,]|(?:vingt|trente|quarante|cinquante|soixante|cent|mille|dix|et)[ -])";
const DEBUT_EN =
  "(?<![\\p{L}\\d]|\\d[.,]|[\\p{L}\\d]-|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand) (?:and )?|(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (?=hundred))";

const MESURE_FR = new RegExp(
  `${DEBUT_FR}(\\d{1,4}|${Object.keys(FRANCAIS).join("|")})(?![\\p{L}\\d]|[.,]\\d)` +
    `(?: (ans?|années?|mois|semaines?|jours?|heures?|minutes?)(?!\\p{L})(?! et demie?)|(?= ?(?:[.;:!?)]|$)))`,
  "gu",
);
const MESURE_EN = new RegExp(
  `${DEBUT_EN}(\\d{1,4}|${Object.keys(ANGLAIS).join("|")})(?![\\p{L}\\d]|[.,]\\d)` +
    `(?:[ -](year|month|week|day|hour|minute)s?(?![\\p{L}])| (?!hundred|thousand|million|billion|percent|per cent|and a half)|(?=[.,;:!?)%]|$))`,
  "gu",
);

interface Duree extends Portion {
  readonly valeur: number;
  /** « » : aucune unité (nombre seul devant une ponctuation). */
  readonly unite: string;
}

function dureesFrancaises(texte: string): Duree[] {
  return [...texte.matchAll(MESURE_FR)].map((m) => ({
    debut: m.index,
    fin: m.index + m[0].length,
    valeur: FRANCAIS[m[1]!] ?? Number(m[1]),
    unite: m[2] === undefined ? "" : UNITE_FR.find(([r]) => r.test(m[2]!))![1],
  }));
}

/** Seuls les nombres écrits en LETTRES ou suivis d'une unité de temps prouvent quelque chose. */
function dureesProuvees(texte: string, extraits: ReadonlyArray<string>): Duree[] {
  const lues = extraits.flatMap((x) =>
    [...enPlace(x).matchAll(MESURE_EN)].map((m) => ({
      valeur: ANGLAIS[m[1]!] ?? Number(m[1]),
      unite: m[2] ?? "",
    })),
  );
  return dureesFrancaises(texte).filter((d) =>
    lues.some((l) => l.valeur === d.valeur && (d.unite === "" || d.unite === l.unite)),
  );
}

// ── Normes ──────────────────────────────────────────────────────────────────────────────────────

const NORME = new RegExp(
  `(?<![\\p{L}\\p{N}])(ISO(?:/IEC)?|IATF|EN)[ \\u00a0-]?(\\d{4,5})(?:-\\d{1,2})?( ?: ?(?:19|20)\\d{2})?${PAS_UNE_QUANTITE}`,
  "gu",
);

/** « ISO/IEC 27001 » et « ISO 27001 » sont la même norme. « EN 2025 » n'en est pas une. */
function normesDe(texte: string): Array<Portion & { nom: string; edition: string | null }> {
  return [...texte.normalize("NFKC").matchAll(NORME)]
    .filter((m) => !(m[1] === "EN" && /^(?:19|20)\d\d$/.test(m[2]!)))
    .map((m) => ({
      debut: m.index,
      fin: m.index + m[0].length,
      nom: `${m[1]!.replace("/IEC", "")} ${m[2]}`,
      edition: m[3] === undefined ? null : m[3].replace(/\D/g, ""),
    }));
}

/** La norme (et son édition, si l'énoncé la donne) figure-t-elle dans la page ou l'extrait ? */
function normesProuvees(texte: string, lus: ReadonlyArray<string>): Portion[] {
  const connues = lus.flatMap(normesDe);
  return normesDe(texte).filter((n) =>
    connues.some((c) => c.nom === n.nom && (n.edition === null || c.edition === n.edition)),
  );
}

// ── Années d'édition ────────────────────────────────────────────────────────────────────────────

/** Une édition d'enquête ou de rapport date des CHIFFRES : elle suit la règle d'âge ordinaire. */
const DOCUMENT_CHIFFRE =
  /(?<!\p{L})(?:survey|report|barometer|study|poll|census|index|enquête|rapport|baromètre|étude|sondage|observatoire|recensement|panorama)/iu;
const EDITIONS: ReadonlyArray<RegExp> = [
  /(?<![\p{L}\d])(?:ISO(?:\/IEC)?|IATF|EN)[ \u00a0-]?\d{4,5}(?:-\d{1,2})? ?: ?(?:19|20)\d{2}(?!\d)/gu,
  /(?<![\p{L}\d])(?:19|20)\d{2}[ -](?:edition|version|revision)(?!\p{L})/giu,
  /(?<!\p{L})(?:édition|edition|version|révision|revision) (?:de |of )?(?:19|20)\d{2}(?!\d)/giu,
];

/** Le texte sans les années d'une ÉDITION citée (« the 2015 edition », « ISO 9001:2015 »). */
export function sansAnneesDEdition(texte: string): string {
  const net = texte.normalize("NFKC");
  const documentChiffre = DOCUMENT_CHIFFRE.test(net);
  return EDITIONS.reduce(
    (t, motif, i) =>
      // La norme suivie de « :année » reste une édition, quel que soit le reste de la phrase.
      i > 0 && documentChiffre
        ? t
        : t.replace(motif, (m) => m.replace(/(?:19|20)\d{2}(?!\d)(?!.*\d{4})/u, "")),
    net,
  );
}

// ── Réunion ─────────────────────────────────────────────────────────────────────────────────────

/** Portions de `texte` prouvées par les extraits anglais, ou par une norme présente dans la page. */
export function portionsProuvees(
  texte: string,
  extraits: ReadonlyArray<string>,
  pages: ReadonlyArray<string>,
): Portion[] {
  const t = enPlace(texte);
  return [
    ...datesProuvees(t, extraits),
    ...dureesProuvees(t, extraits),
    ...normesProuvees(texte, [...extraits, ...pages]),
  ];
}

/** La valeur ENTIÈRE (date ou durée) est-elle celle de l'extrait anglais ? */
export function valeurEnAnglais(valeur: string, extrait: string): boolean {
  const v = enPlace(valeur)
    .trim()
    .replace(/^(?:le|au|depuis le) /, "");
  return [...datesProuvees(v, [extrait]), ...dureesProuvees(v, [extrait])].some(
    (p) => p.debut === 0 && p.fin === v.length,
  );
}
