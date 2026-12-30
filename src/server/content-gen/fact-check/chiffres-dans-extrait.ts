/**
 * Un chiffre attribué à une source figure-t-il dans l'extrait LU de cette source ? (AUD-L5b-1)
 *
 * Réglage CONTENU_CHIFFRE_DANS_EXTRAIT (éteint par défaut), qui exige aussi
 * CONTENU_SOURCES_AVEC_EXTRAIT. Aucune lecture réseau ni base : l'appelant fournit les extraits.
 * Dans le doute (source non lue, nombre en lettres, autre unité), rien n'est retenu.
 *
 * AUD-L5b-3 : ne retient JAMAIS plus que la première version (75dc9151) : un chiffre absent doit
 * aussi avoir été retenu par `retenusAvant`. Ce qu'elle retenait et qui n'est plus lu comme une
 * mesure reste compté dans `nonVerifiables` (sauf date, téléphone, numéro de référence).
 */

import { detectHallucinations } from "@/data/external-links/helpers";
import { marquerBlocsExemple } from "./blocs-exemple";
import { sourcesAvecExtraitActif } from "../links/extraits-sources";
import { retirerSectionSourcesPlateforme } from "./claims-extractor";
import { nombresDe, nombresSitues, type NombreTrouve } from "./nombres";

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

/** Découpage de 75dc9151 : sert seulement à ne rien retenir de plus qu'elle. */
const COUPURE_DE_PHRASE_AVANT = /(?<=[.!?](?:<\/[a-z]+>)*)\s+(?=(?:<[^>]+>)*[A-ZÀÉÈÔÎÂÊÛ])/u;

/** Blocs (HTML gardé, pour les liens) p, li, td, h2, h3 hors blocs d'hypothèses. */
function blocsControles(bodyHtml: string): string[] {
  const segments = retirerSectionSourcesPlateforme(bodyHtml).split(/(?=<(?:p|li|td|h2|h3)[\s>])/i);
  const hypotheses = marquerBlocsExemple(segments);
  return segments.flatMap((segment, i) => {
    if (hypotheses[i] || !/^<(?:p|li|td|h2|h3)[\s>]/i.test(segment)) return [];
    return [segment.split(/<\/(?:p|li|td|h2|h3)>/i)[0] ?? ""];
  });
}

interface Phrase {
  readonly sourceIds: string[];
  readonly phrase: string;
  /** Position de la phrase dans le texte du bloc. */
  readonly debut: number;
}

function phrasesDuBloc(bloc: string, texteDuBloc: string, coupure: RegExp): Phrase[] {
  let curseur = 0;
  return bloc.split(coupure).map((brute) => {
    const phrase = texteNu(brute).normalize("NFKC");
    const trouve = texteDuBloc.indexOf(phrase, curseur);
    const debut = trouve < 0 ? curseur : trouve;
    curseur = debut + phrase.length;
    return { sourceIds: [...new Set(detectHallucinations(brute).valid)], phrase, debut };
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
  [/^\s?[kK](?![\p{L}\p{N}€])/u, "k", "nb", 1e3],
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
];

/** « point » n'est une unité qu'en points de pourcentage, de base, ou après une variation « de ». */
const RE_POINTS_QUALIFIES = /^\s?points?\s+de\s+(?:pourcentage|base)(?!\p{L})/iu;
const RE_POINTS = /^\s?points?(?!\p{L})/iu;
const RE_VARIATION_DE = /(?<!\p{L})(?:hausse|baisse|gain|recul|progression)\s+de\s+$/iu;
/** Entier (> 10) suivi de l'un de ces mots : une mesure. */
const RE_ENTIER_COMPTE =
  /^\s+(?:mois|ans?|semaines?|entreprises?|PME|TPE|personnes?|clients?|collaborateurs?|emplois?|postes?|dollars?)(?!\p{L})/iu;
const RE_MULTIPLIE_PAR = /(?<!\p{L})multiplié(?:e|s|es)?\s+par\s+$/iu;
/** Dates, téléphones et suites de version : ni contrôlés ni comptés. */
const RE_HORS_MESURE =
  /(?<!\p{N})\d{1,2}(?:er)?\s+(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)(?!\p{L})(?:\s+\d{4})?|(?<!\p{N})\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}(?!\p{N})|(?<!\p{N})\d{4}-\d{2}-\d{2}(?!\p{N})|(?<!\p{N})(?:\+33\s?|0)[1-9](?:[ .-]?\d{2}){4}(?!\p{N})|\d+(?:\.\d+){2,}/giu;

const spansHorsMesure = (t: string): [number, number][] =>
  [...t.matchAll(RE_HORS_MESURE)].map((m) => [m.index ?? 0, (m.index ?? 0) + m[0].length]);
const dans = (spans: [number, number][], i: number): boolean =>
  spans.some(([a, b]) => i >= a && i < b);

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
  /** Entier sans unité ni mesure, hors année, date, téléphone et référence : compté à part. */
  readonly nu: boolean;
  /** Étendue du nombre dans le texte normalisé. */
  readonly debut: number;
  readonly fin: number;
}

function lireNombres(texte: string): Nombre[] {
  const t = texte.normalize("NFKC");
  const denominateurs = new Set<number>();
  const horsMesure = spansHorsMesure(t);
  return [...t.matchAll(RE_CHIFFRES)].flatMap((m) => {
    const debut = m.index ?? 0;
    const fin = debut + m[0].length;
    const apres = t.slice(fin, fin + 80);
    const avant = t.slice(0, debut);
    const points =
      RE_POINTS_QUALIFIES.test(apres) || (RE_POINTS.test(apres) && RE_VARIATION_DE.test(avant));
    const [, cleUnite = "", famille = "nb", facteur = 1] =
      UNITES.find(([motif]) => motif.test(apres)) ??
      (points ? [RE_POINTS, "point", "point", 1] : []);
    // « 1er », « 3D » : pas des nombres.
    if (!cleUnite && /^\p{L}/u.test(apres)) return [];
    const entier = (m[1] ?? "").replace(/[ .]/g, "");
    const dec = m[3] ?? "";
    const brut = Number(dec ? `${entier}.${dec}` : entier);
    // « 2 000 » écrit avec un séparateur de milliers n'est pas une année.
    const annee = !dec && brut >= 1900 && brut <= 2100 && entier === m[1];
    let mesure = cleUnite !== "";
    if (!mesure && !annee && !RE_NUMERO_DE_REFERENCE.test(avant) && !dans(horsMesure, debut)) {
      const sur = RE_SUR.exec(apres);
      if (sur) denominateurs.add(fin + (sur[1] ?? "").length);
      const entierCompte =
        !dec &&
        brut > 10 &&
        (brut >= 1000 || RE_ENTIER_COMPTE.test(apres) || RE_MULTIPLIE_PAR.test(avant));
      // Une décimale à point sans unité est une version, pas une mesure française.
      mesure =
        m[2] === "," ||
        sur !== null ||
        RE_FOIS.test(apres) ||
        denominateurs.has(debut) ||
        entierCompte;
    }
    return [
      {
        cle: `${dec ? `${entier}.${dec}` : entier}${cleUnite}`,
        famille,
        brut,
        valeur: brut * facteur,
        pas: facteur * 10 ** -dec.length,
        mesure,
        nu:
          !mesure &&
          !annee &&
          !dec &&
          !RE_NUMERO_DE_REFERENCE.test(avant) &&
          // « 6353-1 », « 27001:2022 » : la suite d'un numéro composé.
          !/\d[-.:]$/.test(avant) &&
          !dans(horsMesure, debut),
        debut,
        fin,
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
  // Un arrondi n'atteint jamais « 0 % » ni « 100 % » : ce serait dire « aucun » ou « tous ».
  if (article.famille === "%" && (article.valeur === 0 || article.valeur === 100)) return false;
  return (
    egaux(Math.round(source.valeur / article.pas) * article.pas, article.valeur) &&
    Math.abs(article.valeur - source.valeur) <= TOLERANCE_ARRONDI_RELATIVE * Math.abs(source.valeur)
  );
}

/** Nombres de l'extrait ; les pages anglaises écrivent « 4.5 » et « 12,000 » : lus aussi. */
function nombresDeLExtrait(extrait: string): Nombre[] {
  const heures = extrait.replace(/(\d)\s?h(?![\p{L}\p{N}])/gu, "$1 heures");
  const anglais = heures
    .replace(/(\d),(?=\d{3}(?!\d))/g, "$1")
    .replace(/(\d)\.(?=\d{1,2}(?![\d.]))/g, "$1,");
  return [...lireNombres(heures), ...lireNombres(anglais)];
}

/** Statistiques écrites en lettres (« un sur trois ») : signalées, jamais retenues. */
const enLettres = (phrase: string): string[] =>
  nombresDe(phrase.replace(/(\d)\s*pour[\s-]cent(?!\p{L})/giu, "$1 %"))
    .filter((n) => n.cle.startsWith("txt:"))
    .map((n) => n.cle.slice(4));

// ── Ce que retenait 75dc9151 ───────────────────────────────────────────────────────────────────

const MULTIPLICATEURS_AVANT: Readonly<Record<string, number>> = {
  "k€": 1e3,
  "m€": 1e6,
  million: 1e6,
  milliard: 1e9,
};
const uniteAvant = (n: NombreTrouve): string =>
  n.cle.replace(/^[\d.]+/, "").replace(/^(million|milliard)s$/, "$1");
const grandeurAvant = (n: NombreTrouve): number =>
  n.valeur * (MULTIPLICATEURS_AVANT[uniteAvant(n)] ?? 1);

/** Positions (dans le bloc) et clés des chiffres que 75dc9151 retenait. */
function retenusAvant(
  bloc: string,
  texteDuBloc: string,
  extraitPour: (id: string) => string | null,
): Map<number, { cle: string; phrase: string; sourceIds: string[] }> {
  const retenus = new Map<number, { cle: string; phrase: string; sourceIds: string[] }>();
  for (const p of phrasesDuBloc(bloc, texteDuBloc, COUPURE_DE_PHRASE_AVANT)) {
    if (p.sourceIds.length === 0) continue;
    const extraits = p.sourceIds.map((id) => extraitPour(id));
    if (extraits.some((e) => !e)) continue;
    const lus = extraits.flatMap((e) => {
      const anglais = (e ?? "")
        .replace(/(\d),(?=\d{3}(?!\d))/g, "$1")
        .replace(/(\d)\.(?=\d{1,2}(?![\d.]))/g, "$1,");
      return [...nombresDe(e ?? ""), ...nombresDe(anglais)];
    });
    for (const n of nombresSitues(p.phrase)) {
      if (!n.notable || n.annee || n.cle.startsWith("txt:")) continue;
      if (lus.some((x) => x.valeur === n.valeur || grandeurAvant(x) === grandeurAvant(n))) continue;
      retenus.set(p.debut + n.position, { cle: n.cle, phrase: p.phrase, sourceIds: p.sourceIds });
    }
  }
  return retenus;
}

export function controlerChiffresDansExtrait(
  bodyHtml: string,
  extraitPour: (id: string) => string | null,
): ControleChiffres {
  const resultat: ControleChiffres = { absents: [], nonVerifiables: [] };
  for (const bloc of blocsControles(bodyHtml)) {
    const texteDuBloc = texteNu(bloc).normalize("NFKC");
    const avant = retenusAvant(bloc, texteDuBloc, extraitPour);
    /** Positions retenues avant et déjà traitées ici (vérifiées, absentes ou signalées). */
    const traitees = new Set<number>();
    for (const { sourceIds, phrase, debut } of phrasesDuBloc(
      bloc,
      texteDuBloc,
      COUPURE_DE_PHRASE,
    )) {
      if (sourceIds.length === 0) continue;
      const nombres = lireNombres(phrase);
      const mesures = nombres.filter((n) => n.mesure);
      const nus = nombres.filter((n) => n.nu);
      const lettres = enLettres(phrase);
      if (mesures.length + nus.length + lettres.length === 0) continue;
      const extraits = sourceIds.map((id) => extraitPour(id));
      const lus = extraits.flatMap((e) => (e ? nombresDeLExtrait(e) : []));
      const nonVerifiable = (raison: string) => resultat.nonVerifiables.push({ phrase, raison });
      for (const l of lettres) nonVerifiable(`nombre écrit en lettres (${l})`);
      const retenusIci = (n: Nombre): number[] =>
        [...avant.keys()].filter((i) => i >= debut + n.debut && i < debut + n.fin);
      for (const n of nus) {
        for (const i of retenusIci(n)) traitees.add(i);
        if (lus.some((x) => correspond(n, x))) continue;
        nonVerifiable(`entier sans unité reconnue (${n.cle})`);
      }
      for (const n of mesures) {
        const couvertes = retenusIci(n);
        for (const i of couvertes) traitees.add(i);
        if (lus.some((x) => correspond(n, x))) {
          continue;
        } else if (extraits.some((e) => !e)) {
          nonVerifiable(`source sans extrait lu (${n.cle})`);
        } else if (lus.some((x) => egaux(x.brut, n.brut) || egaux(x.valeur, n.valeur))) {
          nonVerifiable(`même valeur avec une autre unité (${n.cle})`);
        } else if (couvertes.length === 0) {
          nonVerifiable(`forme non retenue : mesure à blanc seulement (${n.cle})`);
        } else {
          resultat.absents.push({ phrase, nombre: n.cle, sourceIds });
        }
      }
    }
    // Rien de ce qui était retenu ne disparaît sans trace.
    const horsMesure = spansHorsMesure(texteDuBloc);
    for (const [i, r] of avant) {
      if (traitees.has(i) || dans(horsMesure, i)) continue;
      if (RE_NUMERO_DE_REFERENCE.test(texteDuBloc.slice(0, i))) continue;
      resultat.nonVerifiables.push({
        phrase: r.phrase,
        raison: `chiffre sans unité reconnue ou détaché de sa source (${r.cle})`,
      });
    }
  }
  return resultat;
}
