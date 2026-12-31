/**
 * Un fait JUSTE lu sur une page anglaise ne doit pas être jeté parce qu'il s'écrit autrement : date,
 * durée, nombre en lettres, numéro de norme ou de clause, année d'édition, extrait coupé. Module PUR. Il n'ajoute
 * aucun refus et n'admet jamais un chiffre absent de la source.
 */

import type { NombreTrouve } from "./nombres";
import { MOIS_ANGLAIS, MOIS_FRANCAIS } from "./mois";

// ── Dates ───────────────────────────────────────────────────────────────────────────────────────

const MOIS = new Map<string, number>(
  [MOIS_FRANCAIS, MOIS_ANGLAIS].flatMap((liste) =>
    liste.flatMap((noms, i) => noms.map((nom) => [nom, i + 1] as const)),
  ),
);
const NOMS = [...MOIS.keys()].sort((a, b) => b.length - a.length).join("|");
const JOUR = "(\\d{1,2})(?:er|st|nd|rd|th)?";
const AN = "((?:19|20)\\d{2})(?!\\d)";
const RE_DATE = new RegExp(
  [
    `(?<![\\p{L}\\d])${JOUR}\\s+(?:of\\s+)?(${NOMS})(?!\\p{L})\\.?,?\\s+${AN}`,
    `(?<!\\p{L})(${NOMS})(?!\\p{L})\\.?\\s+${JOUR}(?!\\d),?\\s+${AN}`,
    `(?<!\\p{L})(${NOMS})(?!\\p{L})\\.?,?\\s+${AN}`,
  ].join("|"),
  "giu",
);

interface DateEcrite {
  readonly debut: number;
  readonly fin: number;
  /** « 2026-9-16 », ou « 2026-9 » pour un mois sans jour. */
  readonly cle: string;
}

function datesDe(texte: string): DateEcrite[] {
  return [...texte.normalize("NFKC").matchAll(RE_DATE)].map((m) => {
    const [tout, j1, m1, a1, m2, j2, a2, m3, a3] = m;
    const mois = MOIS.get((m1 ?? m2 ?? m3 ?? "").toLowerCase());
    const jour = j1 ?? j2;
    return {
      debut: m.index,
      fin: m.index + tout.length,
      cle: `${a1 ?? a2 ?? a3 ?? ""}-${String(mois)}${jour ? `-${Number(jour)}` : ""}`,
    };
  });
}

const porteLaDate = (cle: string, extraits: ReadonlyArray<string>): boolean =>
  extraits.some((x) => datesDe(x).some((d) => d.cle === cle));

// ── Durées et nombres en lettres ────────────────────────────────────────────────────────────────

const FR: Readonly<Record<string, number>> = {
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
const EN: Readonly<Record<string, number>> = {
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
  "a hundred": 100,
  "one hundred": 100,
  hundred: 100,
};
const UNITE_FR: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(?:ans?|années?)$/u, "an"],
  [/^mois$/u, "mois"],
  [/^jours?$/u, "jour"],
  [/^heures?$/u, "heure"],
];
const UNITE_EN: Readonly<Record<string, string>> = {
  year: "an",
  month: "mois",
  day: "jour",
  hour: "heure",
};
/** Suite qui fait du nombre une autre mesure : un nombre anglais seul ne la prouve jamais. */
const AUTRE_MESURE =
  /^\s*(?:[%€$]|k€|m€|md€|(?:pour cents?|pourcents?|euros?|dollars?|mille|milliers?|millions?|milliards?|semaines?|minutes?|secondes?|fois|points?|sur)(?!\p{L}))/iu;

/** Autre nombre juste avant (« twenty-three », « two hundred ») : le mot n'est qu'un morceau. */
const AVANT_EN =
  "(?<![\\p{L}\\d.,-])(?<!(?:hundred|thousand|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?: and)? )(?<!(?:two|three|four|five|six|seven|eight|nine) (?=hundred))";
const NOMBRE_EN = `(\\d+|${Object.keys(EN)
  .sort((a, b) => b.length - a.length)
  .join("|")})`;
const RE_DUREE_EN = new RegExp(
  `${AVANT_EN}${NOMBRE_EN}[\\s-]+(year|month|day|hour)s?(?!\\p{L})`,
  "giu",
);
const RE_MOT_EN = new RegExp(
  `${AVANT_EN}(${Object.keys(EN)
    .sort((a, b) => b.length - a.length)
    .join(
      "|",
    )})(?![\\p{L}\\d])(?![\\s-]*(?:and|hundred|thousand|million|billion|percent|per cent|%|years?|months?|weeks?|days?|hours?|minutes?)(?!\\p{L}))(?!-)`,
  "giu",
);

const valeurEn = (mot: string): number => EN[mot.toLowerCase()] ?? Number(mot);

interface MesureFr {
  readonly valeur: number;
  /** « an », « mois », « jour », « heure » ; `null` : nombre sans unité de temps. */
  readonly unite: string | null;
  readonly longueur: number;
}

/** Le nombre continue (« vingt et un », « 1 500 ») ou s'ajoute une demie : ce début n'est pas le nombre. */
const NOMBRE_PLUS_LONG = new RegExp(
  `^(?:[ .,]?\\d|[\\s-]+(?:(?:et[\\s-]+)?(?:${Object.keys(FR).join("|")})|\\p{L}+\\s+et\\s+demie?|et\\s+demie?)(?!\\p{L}))`,
  "iu",
);

/** Le nombre écrit au début de `suite` (chiffres ou lettres) et l'unité de temps qui le suit. */
function mesureFr(suite: string): MesureFr | null {
  const m = /^(\d+(?![\d.,]\d)|\p{L}+(?![\p{L}-]))(?:(\s+)(\p{L}+))?/u.exec(suite);
  if (!m) return null;
  const [tout, mot = "", , nom = ""] = m;
  const valeur = FR[mot.toLowerCase()] ?? Number(mot);
  if (!Number.isFinite(valeur) || NOMBRE_PLUS_LONG.test(suite.slice(mot.length))) return null;
  const unite = UNITE_FR.find(([re]) => re.test(nom.toLowerCase()))?.[1] ?? null;
  if (unite !== null) return { valeur, unite, longueur: tout.length };
  return AUTRE_MESURE.test(suite.slice(mot.length))
    ? null
    : { valeur, unite, longueur: mot.length };
}

/** « six » s'écrit pareil dans les deux langues : seul un extrait en anglais est lu ainsi. */
const EN_ANGLAIS = /(?<!\p{L})(?:the|and|of|is|are|with|within|for|from)(?!\p{L})/iu;

function porteLaMesure(m: MesureFr, extraits: ReadonlyArray<string>): boolean {
  return extraits.some((x) => {
    const t = x.normalize("NFKC");
    if (!EN_ANGLAIS.test(t)) return false;
    return m.unite !== null
      ? [...t.matchAll(RE_DUREE_EN)].some(
          ([, n = "", u = ""]) => valeurEn(n) === m.valeur && UNITE_EN[u.toLowerCase()] === m.unite,
        )
      : [...t.matchAll(RE_MOT_EN)].some(([, n = ""]) => valeurEn(n) === m.valeur);
  });
}

// ── Numéro d'une norme ──────────────────────────────────────────────────────────────────────────

const PREFIXE_NORME = "(?:NF\\s)?(?:EN\\s)?(?:ISO(?:/IEC)?|IATF|IEC|EN)";
const AVANT_NUMERO = new RegExp(`(?<![\\p{L}])(${PREFIXE_NORME})[\\s-]?$`, "u");
const AVANT_EDITION_NORME = new RegExp(`(?<![\\p{L}])(${PREFIXE_NORME})[\\s-]?(\\d{3,5}):$`, "u");

/** Le nombre est-il le nom d'une norme que la page lue porte aussi ? */
function estNumeroDeNorme(avant: string, nombre: string, pages: ReadonlyArray<string>): boolean {
  if (!/^\d{3,5}$/.test(nombre)) return false;
  const edition = AVANT_EDITION_NORME.exec(avant);
  const norme = edition ?? AVANT_NUMERO.exec(avant);
  if (!norme) return false;
  const prefixe = norme[1]!.replace(/\s/g, "[\\s-]?");
  const numero = edition ? `${edition[2]!}\\s?:\\s?${nombre}` : nombre;
  const motif = new RegExp(`(?<![\\p{L}])${prefixe}[\\s-]?${numero}(?!\\d)`, "u");
  return pages.some((p) => motif.test(p.normalize("NFKC")));
}

// ── Numéro d'une clause d'une norme ─────────────────────────────────────────────────────────────

/** « clause 10.2 », « article 8.7 » : le numéro, sans le mot qui l'annonce (groupe 1). */
const RE_CLAUSE =
  /(?<![\p{L}])(?:clauses?|articles?|chapitres?|chapters?|paragraphes?|paragraphs?|sections?|§)\s*(\d{1,2}(?:\.\d{1,2}){0,3})(?![\d%€]|[.,]\d)/giu;
/** « article 8.7 du code … » : un texte de loi, pas une norme. */
const D_UNE_LOI =
  /^\s*(?:du code|de la loi|du décret|du règlement|de la directive|de l['’]arrêté)/iu;
const NOM_DE_NORME = `(?<![\\p{L}])${PREFIXE_NORME}[\\s-]?\\d{3,5}(?!\\d)`;
/** « À côté » du nom de la norme, en caractères. */
const VOISINAGE = 80;
const FIN_DE_PHRASE_DE_PAGE = /(?<=[.!?])\s+(?=[\p{Lu}«"“])|\n\s*\n/u;

const normesDe = (t: string): string[] =>
  [...t.matchAll(new RegExp(NOM_DE_NORME, "gu"))].map((m) => m[0].replace(/\D/g, ""));

/**
 * Le nombre en `position` est-il le numéro d'une clause que la page lue porte, dans la même phrase
 * que le nom d'une norme ou juste à côté ? Si le texte nomme une norme, c'est de celle-là qu'il faut.
 */
function estClauseDeNorme(texte: string, position: number, pages: ReadonlyArray<string>): boolean {
  const clause = [...texte.matchAll(RE_CLAUSE)].find((m) => {
    const debut = m.index + m[0].length - m[1]!.length;
    return position >= debut && position < m.index + m[0].length;
  });
  if (!clause || D_UNE_LOI.test(texte.slice(clause.index + clause[0].length))) return false;
  const nommees = normesDe(texte);
  const laBonne = (t: string) => {
    const lues = normesDe(t);
    return nommees.length === 0 ? lues.length > 0 : lues.some((n) => nommees.includes(n));
  };
  return pages.some((page) => {
    const p = page.normalize("NFKC");
    return [...p.matchAll(RE_CLAUSE)].some((m) => {
      if (m[1] !== clause[1]) return false;
      const fin = m.index + m[0].length;
      if (laBonne(p.slice(Math.max(0, m.index - VOISINAGE), fin + VOISINAGE))) return true;
      const avant = p.slice(0, m.index).split(FIN_DE_PHRASE_DE_PAGE).at(-1) ?? "";
      const apres = p.slice(fin).split(FIN_DE_PHRASE_DE_PAGE)[0] ?? "";
      return laBonne(`${avant}${m[0]}${apres}`);
    });
  });
}

/** La valeur annoncée (« clause 10.2 », « 10.2 ») est-elle la clause de norme que l'énoncé cite ? */
export function valeurEstClauseDeNorme(valeur: string, enonce: string, page: string): boolean {
  const v = valeur
    .normalize("NFKC")
    .trim()
    .replace(/^(?:la\s+|le\s+|l['’])/iu, "");
  const t = enonce.normalize("NFKC");
  return [...t.matchAll(RE_CLAUSE)].some(
    (m) =>
      (v === m[1] || v.toLowerCase() === m[0].toLowerCase()) &&
      estClauseDeNorme(t, m.index + m[0].length - m[1]!.length, [page]),
  );
}

// ── Point d'entrée ──────────────────────────────────────────────────────────────────────────────

/** Le nombre `n` de `texte`, absent tel quel des extraits, y est-il écrit autrement ? */
export function prouveAutrement(
  texte: string,
  n: NombreTrouve & { readonly position: number },
  extraits: ReadonlyArray<string>,
  pages: ReadonlyArray<string>,
): boolean {
  const t = texte.normalize("NFKC");
  const date = datesDe(t).find((d) => n.position >= d.debut && n.position < d.fin);
  if (date && porteLaDate(date.cle, extraits)) return true;
  if (estNumeroDeNorme(t.slice(Math.max(0, n.position - 30), n.position), n.cle, pages)) {
    return true;
  }
  if (estClauseDeNorme(t, n.position, pages)) return true;
  const mesure = mesureFr(t.slice(n.position));
  return mesure !== null && porteLaMesure(mesure, extraits);
}

/** La valeur annoncée est-elle tout entière une date ou une durée que l'extrait écrit en anglais ? */
export function valeurEcriteEnAnglais(valeur: string, extrait: string): boolean {
  const v = valeur
    .normalize("NFKC")
    .trim()
    .replace(/^le\s+/iu, "");
  const [date] = datesDe(v);
  if (date) return date.debut === 0 && date.fin === v.length && porteLaDate(date.cle, [extrait]);
  const mesure = mesureFr(v);
  return (
    mesure !== null &&
    mesure.unite !== null &&
    mesure.longueur === v.length &&
    porteLaMesure(mesure, [extrait])
  );
}

// ── Année d'une édition citée ───────────────────────────────────────────────────────────────────

/** « L'édition 2015 du baromètre » date une étude : la règle d'âge garde alors toute sa force. */
const UNE_ETUDE =
  /(?<!\p{L})(?:études?|enquêtes?|baromètres?|rapports?|sondages?|surveys?|reports?|stud(?:y|ies)|barometers?|polls?)(?!\p{L})/iu;
const EDITIONS: ReadonlyArray<RegExp> = [
  new RegExp(`(?<![\\p{L}])${PREFIXE_NORME}[\\s-]?\\d{3,5}\\s?:\\s?(?:19|20)\\d{2}(?!\\d)`, "gu"),
  /(?<!\d)(?:19|20)\d{2}\s+(?:edition|version|revision)(?!\p{L})/giu,
  /(?<!\p{L})(?:édition|edition|version|révision|revision)\s+(?:(?:de|of)\s+)?(?:19|20)\d{2}(?!\d)/giu,
];

/** Le texte sans l'année des éditions citées (« ISO 9001:2015 », « the 2015 edition »). */
export function sansAnneesDEdition(texte: string): string {
  if (UNE_ETUDE.test(texte)) return texte;
  return EDITIONS.reduce(
    (t, motif) => t.replace(motif, (m) => m.replace(/(?:19|20)\d{2}(?!\d)(?!.*\d)/, "xxxx")),
    texte,
  );
}

// ── Extrait coupé au milieu d'une phrase ────────────────────────────────────────────────────────

export const EXTRAIT_COMPLETE_MAX = 600;
/** Fin de phrase, ou bord de bloc qui interdit de continuer (groupe 1). */
const FIN_OU_BORD =
  /[.!?]+[»”"')\]]*(?=\s+[«"“(]?[\p{Lu}\d]|[^\S\n]*(?:\n|$))|(\n\s*(?=[\n#*•|-]|\p{Lu})|[|<])/gu;
const ABREVIATION =
  /(?<!\p{L})(?:e\.g|i\.e|cf|vs|no|art|approx|env|max|min|inc|mr|dr|st|jan|feb|sept?|oct|nov|dec)$/iu;

function finDePhrase(page: string, depuis: number): number | null {
  FIN_OU_BORD.lastIndex = depuis;
  for (let m = FIN_OU_BORD.exec(page); m; m = FIN_OU_BORD.exec(page)) {
    if (m[1] !== undefined) return null;
    if (!ABREVIATION.test(page.slice(Math.max(0, m.index - 8), m.index))) {
      return m.index + m[0].length;
    }
  }
  return null;
}

/**
 * L'extrait complété jusqu'à la fin de sa phrase, COPIÉ de la page. Inchangé s'il finit déjà une
 * phrase, s'il n'est pas retrouvé, si la fin n'est pas sûre ou si elle dépasse 600 caractères.
 */
export function completerExtrait(extrait: string, page: string): string {
  const e = extrait.trim();
  if (e === "" || /(?:[.!?:]|…)[»”"')\]]*$/u.test(e)) return extrait;
  const motif = e
    .split(/\s+/)
    .map((mot) => mot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+");
  const trouve = new RegExp(motif, "u").exec(page);
  if (!trouve) return extrait;
  const fin = finDePhrase(page, trouve.index + trouve[0].length);
  if (fin === null) return extrait;
  const complet = page.slice(trouve.index, fin);
  return complet.length <= EXTRAIT_COMPLETE_MAX ? complet : extrait;
}
