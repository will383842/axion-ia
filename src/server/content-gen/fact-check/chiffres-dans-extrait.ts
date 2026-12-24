/**
 * Un chiffre attribué à une source figure-t-il dans l'extrait LU de cette source ? (AUD-L5b-1)
 *
 * Réglage CONTENU_CHIFFRE_DANS_EXTRAIT (éteint par défaut), qui exige aussi
 * CONTENU_SOURCES_AVEC_EXTRAIT. Aucune lecture réseau ni base : l'appelant fournit les extraits.
 * Dans le doute (source non lue, nombre en lettres, autre unité), rien n'est retenu.
 */

import { detectHallucinations } from "@/data/external-links/helpers";
import { sourcesAvecExtraitActif } from "../links/extraits-sources";
import { retirerSectionSourcesPlateforme } from "./claims-extractor";
import { marquerBlocsHypotheses, nombresDe } from "./nombres";

export function chiffreDansExtraitActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["CONTENU_CHIFFRE_DANS_EXTRAIT"] === "true" && sourcesAvecExtraitActif(env);
}

export interface ChiffreAbsent {
  readonly phrase: string;
  readonly nombre: string;
  readonly sourceIds: string[];
}

export interface ControleChiffres {
  readonly absents: ChiffreAbsent[];
  readonly nonVerifiables: { phrase: string; raison: string }[];
}

const texteNu = (html: string): string =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:nbsp|#160|#8239);/g, " ")
    .replace(/&euro;/g, "€")
    .replace(/&rsquo;/g, "’")
    .replace(/\s+/g, " ")
    .trim();

// Une phrase peut commencer par un chiffre ou un guillemet. Pas de coupure après une abréviation,
// sinon « art. 6,1 » perdrait son contexte.
const COUPURE_DE_PHRASE =
  /(?<=[.!?](?:<\/[a-z]+>)*)(?<!\b(?:art|p|n|L|R|D|v|env)\.)\s+(?=(?:<[^>]+>)*[A-ZÀÉÈÔÎÂÊÛ0-9«“"])/u;

/** Phrases (HTML gardé, pour les liens) des blocs p, li, td, h2, h3 hors blocs d'hypothèses. */
function phrasesDesBlocs(bodyHtml: string): string[] {
  const segments = retirerSectionSourcesPlateforme(bodyHtml).split(/(?=<(?:p|li|td|h2|h3)[\s>])/i);
  const hypotheses = marquerBlocsHypotheses(segments);
  return segments.flatMap((segment, i) => {
    if (hypotheses[i] || !/^<(?:p|li|td|h2|h3)[\s>]/i.test(segment)) return [];
    const bloc = segment.split(/<\/(?:p|li|td|h2|h3)>/i)[0] ?? "";
    return bloc.split(COUPURE_DE_PHRASE);
  });
}

/**
 * Écart relatif maximal accepté pour un arrondi (1 %). Il faut EN PLUS que la source, arrondie à la
 * précision écrite dans l'article, redonne le chiffre de l'article : « 43 % » pour « 42,7 % » passe,
 * « 42,7 % » pour « 43 % » (précision inventée) ou « 43 % » pour « 42,4 % » ne passent pas.
 */
export const TOLERANCE_ARRONDI_RELATIVE = 0.01;

/** Unité écrite après le nombre : [motif, clé, famille comparable, multiplicateur]. */
const UNITES: ReadonlyArray<readonly [RegExp, string, string, number]> = [
  [/^\s?(?:%|pour[\s-]cent(?!\p{L}))/iu, "%", "%", 1],
  [/^\s?[kK]\s?(?:€|[eE]uros?(?!\p{L})|EUR(?!\p{L}))/u, "k€", "€", 1e3],
  [
    /^\s?(?:Mds?|[Mm]illiards?)(?:\s?€|\s+(?:d['’]\s?|de\s)?euros?(?!\p{L}))/u,
    "milliard€",
    "€",
    1e9,
  ],
  [/^\s?[Mm]illions?(?:\s?€|\s+(?:d['’]\s?|de\s)?euros?(?!\p{L}))/u, "million€", "€", 1e6],
  [/^\s?(?:M\s?€|M\s+(?:d['’]\s?)?euros?(?!\p{L})|m€)/u, "m€", "€", 1e6],
  [/^\s?[Mm]illiards?(?!\p{L})/u, "milliard", "nb", 1e9],
  [/^\s?[Mm]illions?(?!\p{L})/u, "million", "nb", 1e6],
  [/^\s?(?:€|[eE]uros?(?!\p{L})|EUR(?!\p{L}))/u, "€", "€", 1],
  [/^\s?heures?(?!\p{L})/iu, "heure", "heure", 1],
  [/^\s?jours?(?!\p{L})/iu, "jour", "jour", 1],
  [/^\s?salariée?s?(?!\p{L})/iu, "salarié", "salarié", 1],
  [/^\s?points?(?!\p{L})/iu, "point", "point", 1],
];

const RE_CHIFFRES =
  /(?<![\p{L}\p{N}.,])(\d{1,3}(?:[ .]\d{3}(?!\d))+|\d+)(?:([.,])(\d+))?(?!\p{N})/gu;
/** Ce qui précède un numéro (article, norme, version, page) : ce n'est pas une mesure. */
const RE_NUMERO_DE_REFERENCE =
  /(?:(?<!\p{L})(?:articles?|art\.|ISO|IEC|normes?|versions?|v\.?|pages?|p\.|n°|numéro|annexe|chapitre|paragraphe|section|GPT|Claude|Gemini|Llama|Mistral)|§|\p{L}-)\s*(?:[LRD]\.\s?)?$/iu;
const RE_FOIS = /^\s?fois\s+(?:plus|moins)(?!\p{L})/iu;
/** « 8 PME sur 10 » : le premier groupe mène au dénominateur, contrôlé lui aussi. */
const RE_SUR =
  /^((?:\s+(?!(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)(?!\p{L}))[\p{L}'’-]+){0,4}?\s+sur\s+)(?:(?:1 ?000|100|10|[2-9])(?![\p{L}\d]|[ .,]\d)|(?:dix|cent|mille)(?!\p{L}))/u;

interface Nombre {
  readonly cle: string;
  readonly famille: string;
  /** Tel qu'écrit (4,1) et ramené à l'unité de base (4 100 000). */
  readonly brut: number;
  readonly valeur: number;
  /** Précision écrite : 100 000 pour « 4,1 millions ». */
  readonly pas: number;
  /** Porte une mesure (unité, décimale, tournure statistique) : seul contrôlé dans l'article. */
  readonly mesure: boolean;
}

function lireNombres(texte: string): Nombre[] {
  const t = texte.normalize("NFKC");
  const denominateurs = new Set<number>();
  return [...t.matchAll(RE_CHIFFRES)].flatMap((m) => {
    const debut = m.index ?? 0;
    const fin = debut + m[0].length;
    const apres = t.slice(fin, fin + 80);
    const [, cleUnite = "", famille = "nb", facteur = 1] =
      UNITES.find(([motif]) => motif.test(apres)) ?? [];
    // « 1er », « 3D » : pas des nombres.
    if (!cleUnite && /^\p{L}/u.test(apres)) return [];
    const entier = (m[1] ?? "").replace(/[ .]/g, "");
    const dec = m[3] ?? "";
    const brut = Number(dec ? `${entier}.${dec}` : entier);
    const annee = !dec && brut >= 1900 && brut <= 2100;
    let mesure = cleUnite !== "";
    if (!mesure && !annee && !RE_NUMERO_DE_REFERENCE.test(t.slice(0, debut))) {
      const sur = RE_SUR.exec(apres);
      if (sur) denominateurs.add(fin + (sur[1] ?? "").length);
      // Une décimale à point sans unité est une version, pas une mesure française.
      mesure = m[2] === "," || sur !== null || RE_FOIS.test(apres) || denominateurs.has(debut);
    }
    return [
      {
        cle: `${dec ? `${entier}.${dec}` : entier}${cleUnite}`,
        famille,
        brut,
        valeur: brut * facteur,
        pas: facteur * 10 ** -dec.length,
        mesure,
      },
    ];
  });
}

const egaux = (a: number, b: number): boolean =>
  Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));

/** Le chiffre de l'article est celui de la source, écrit autrement ou arrondi. */
function correspond(article: Nombre, source: Nombre): boolean {
  if (article.famille !== source.famille) return false;
  if (egaux(article.valeur, source.valeur)) return true;
  return (
    egaux(Math.round(source.valeur / article.pas) * article.pas, article.valeur) &&
    Math.abs(article.valeur - source.valeur) <= TOLERANCE_ARRONDI_RELATIVE * Math.abs(source.valeur)
  );
}

/** Nombres de l'extrait ; les pages anglaises écrivent « 4.5 » et « 12,000 » : lus aussi. */
function nombresDeLExtrait(extrait: string): Nombre[] {
  const anglais = extrait
    .replace(/(\d),(?=\d{3}(?!\d))/g, "$1")
    .replace(/(\d)\.(?=\d{1,2}(?![\d.]))/g, "$1,");
  return [...lireNombres(extrait), ...lireNombres(anglais)];
}

/** Statistiques écrites en lettres (« un sur trois ») : signalées, jamais retenues. */
const enLettres = (phrase: string): string[] =>
  nombresDe(phrase.replace(/(\d)\s*pour[\s-]cent(?!\p{L})/giu, "$1 %"))
    .filter((n) => n.cle.startsWith("txt:"))
    .map((n) => n.cle.slice(4));

export function controlerChiffresDansExtrait(
  bodyHtml: string,
  extraitPour: (id: string) => string | null,
): ControleChiffres {
  const resultat: ControleChiffres = { absents: [], nonVerifiables: [] };
  for (const brute of phrasesDesBlocs(bodyHtml)) {
    const sourceIds = [...new Set(detectHallucinations(brute).valid)];
    if (sourceIds.length === 0) continue;
    const phrase = texteNu(brute);
    const mesures = lireNombres(phrase).filter((n) => n.mesure);
    const lettres = enLettres(phrase);
    if (mesures.length === 0 && lettres.length === 0) continue;
    const extraits = sourceIds.map((id) => extraitPour(id));
    const lus = extraits.flatMap((e) => (e ? nombresDeLExtrait(e) : []));
    const nonVerifiable = (raison: string) => resultat.nonVerifiables.push({ phrase, raison });
    for (const l of lettres) nonVerifiable(`nombre écrit en lettres (${l})`);
    for (const n of mesures) {
      if (lus.some((x) => correspond(n, x))) {
        continue;
      } else if (extraits.some((e) => !e)) {
        nonVerifiable(`source sans extrait lu (${n.cle})`);
      } else if (lus.some((x) => egaux(x.brut, n.brut) || egaux(x.valeur, n.valeur))) {
        nonVerifiable(`même valeur avec une autre unité (${n.cle})`);
      } else {
        resultat.absents.push({ phrase, nombre: n.cle, sourceIds });
      }
    }
  }
  return resultat;
}
