/**
 * Extrait coupé au milieu d'une phrase : complété jusqu'à la fin de la phrase, copiée telle quelle de la
 * page lue. Module pur. Fin introuvable (ligne, cellule, limite de longueur) : l'extrait reste tel quel.
 */

export const EXTRAIT_COMPLETE_MAX = 600;

const DEJA_FINI = /(?:[.!?]|…)["'»”’)\]]{0,3}$/u;
/** Un point après ces mots ne finit pas la phrase. */
const ABREVIATION =
  /(?<![\p{L}])(?:\p{L}|e\.g|i\.e|vs|no|art|mr|mrs|dr|st|approx|cf|fig|sept?|jan|feb|mar|apr|jun|jul|aug|oct|nov|dec)$/iu;
/** Ponctuation de fin, suivie d'une nouvelle phrase ou de la fin de la ligne. */
const FIN = /[.!?]["'»”’)\]]{0,3}(?=[ \t\u00a0]{1,20}[\p{Lu}"«“]|[ \t\u00a0\r]{0,20}(?:\n|$))/gu;

/** Texte comparable, avec pour chaque caractère sa position dans l'original. */
function aplatir(texte: string): { t: string; positions: number[] } {
  let t = "";
  const positions: number[] = [];
  for (let i = 0; i < texte.length; i += 1) {
    let c = texte[i]!;
    if (/\s/.test(c)) {
      if (t.endsWith(" ")) continue;
      c = " ";
    } else if (/[\u2018\u2019]/.test(c)) c = "'";
    else if (/[\u201C\u201D]/.test(c)) c = '"';
    t += c;
    positions.push(i);
  }
  return { t, positions };
}

export function completerExtrait(extrait: string, page: string): string {
  const net = extrait.trim();
  if (DEJA_FINI.test(net)) return extrait;
  const lu = aplatir(page);
  const cherche = aplatir(net).t;
  const i = lu.t.indexOf(cherche);
  if (cherche === "" || i < 0) return extrait;
  const debut = lu.positions[i]!;
  const fin = lu.positions[i + cherche.length - 1]! + 1;
  const suite = page.slice(fin, fin + EXTRAIT_COMPLETE_MAX);
  // La phrase ne traverse ni une ligne, ni une cellule, ni une balise de bloc, ni un texte barré.
  const borne = suite.search(/\n|\t|\||~~|<\/?[a-z]/i);
  for (const m of suite.matchAll(FIN)) {
    if (borne >= 0 && m.index >= borne) break;
    if (m[0].startsWith(".") && ABREVIATION.test(page.slice(Math.max(0, fin - 8), fin + m.index)))
      continue;
    const complet = page.slice(debut, fin + m.index + m[0].length);
    return complet.length <= EXTRAIT_COMPLETE_MAX ? complet : extrait;
  }
  return extrait;
}
