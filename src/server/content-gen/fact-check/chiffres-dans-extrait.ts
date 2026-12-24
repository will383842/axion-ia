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
import { marquerBlocsHypotheses, nombresDe, type NombreTrouve } from "./nombres";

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
    .replace(/\s+/g, " ")
    .trim();

/** Phrases (HTML gardé, pour les liens) des blocs p, li, td, h2, h3 hors blocs d'hypothèses. */
function phrasesDesBlocs(bodyHtml: string): string[] {
  const segments = retirerSectionSourcesPlateforme(bodyHtml).split(/(?=<(?:p|li|td|h2|h3)[\s>])/i);
  const hypotheses = marquerBlocsHypotheses(segments);
  return segments.flatMap((segment, i) => {
    if (hypotheses[i] || !/^<(?:p|li|td|h2|h3)[\s>]/i.test(segment)) return [];
    const bloc = segment.split(/<\/(?:p|li|td|h2|h3)>/i)[0] ?? "";
    return bloc.split(/(?<=[.!?](?:<\/[a-z]+>)*)\s+(?=(?:<[^>]+>)*[A-ZÀÉÈÔÎÂÊÛ])/u);
  });
}

const MULTIPLICATEURS: Readonly<Record<string, number>> = {
  "k€": 1e3,
  "m€": 1e6,
  million: 1e6,
  milliard: 1e9,
};

/** Unité d'un nombre, « millions » et « million » confondus. */
const uniteDe = (n: NombreTrouve): string =>
  n.cle.replace(/^[\d.]+/, "").replace(/^(million|milliard)s$/, "$1");

const grandeur = (n: NombreTrouve): number => n.valeur * (MULTIPLICATEURS[uniteDe(n)] ?? 1);

/** Nombres de l'extrait ; les pages anglaises écrivent « 4.5 » et « 12,000 » : lus aussi. */
function nombresDeLExtrait(extrait: string): NombreTrouve[] {
  const anglais = extrait
    .replace(/(\d),(?=\d{3}(?!\d))/g, "$1")
    .replace(/(\d)\.(?=\d{1,2}(?![\d.]))/g, "$1,");
  return [...nombresDe(extrait), ...nombresDe(anglais)];
}

export function controlerChiffresDansExtrait(
  bodyHtml: string,
  extraitPour: (id: string) => string | null,
): ControleChiffres {
  const resultat: ControleChiffres = { absents: [], nonVerifiables: [] };
  for (const brute of phrasesDesBlocs(bodyHtml)) {
    const sourceIds = [...new Set(detectHallucinations(brute).valid)];
    if (sourceIds.length === 0) continue;
    const phrase = texteNu(brute);
    const notables = nombresDe(phrase).filter((n) => n.notable && !n.annee);
    if (notables.length === 0) continue;
    const extraits = sourceIds.map((id) => extraitPour(id));
    const lus = extraits.flatMap((e) => (e ? nombresDeLExtrait(e) : []));
    const nonVerifiable = (raison: string) => resultat.nonVerifiables.push({ phrase, raison });
    for (const n of notables) {
      if (n.cle.startsWith("txt:")) {
        nonVerifiable(`nombre écrit en lettres (${n.cle.slice(4)})`);
      } else if (lus.some((x) => x.valeur === n.valeur && uniteDe(x) === uniteDe(n))) {
        continue;
      } else if (extraits.some((e) => !e)) {
        nonVerifiable(`source sans extrait lu (${n.cle})`);
      } else if (lus.some((x) => x.valeur === n.valeur || grandeur(x) === grandeur(n))) {
        nonVerifiable(`même valeur avec une autre unité (${n.cle})`);
      } else {
        resultat.absents.push({ phrase, nombre: n.cle, sourceIds });
      }
    }
  }
  return resultat;
}
