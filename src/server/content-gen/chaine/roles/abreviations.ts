/** Abréviations qui ne terminent pas une phrase, pour tous les découpages de la chaîne. Module PUR. */

const AVANT = "(?:^|[\\s(«\"'’>])";
const COURANTES = new RegExp(`${AVANT}(?:art|M|MM|Mme|Dr|p|pp|cf|env|n|St|vol|éd)\\.$`, "u");
const MIN_MAX = new RegExp(`${AVANT}(?:min|max)\\.$`, "u");
/** « L. 441-1 », « R. 442-1 » : seulement quand un chiffre suit (« le plan A. Ensuite » coupe). */
const TEXTE_DE_LOI = new RegExp(`${AVANT}(?:L|R|D|A|LP)\\.$`, "u");

export interface OptionsDecoupe {
  /** « min. » et « max. » recollent même devant une majuscule. */
  readonly minMaxToujours?: boolean;
}

function nePasCouper(avant: string, suite: string, o: OptionsDecoupe): boolean {
  const debut = avant.replace(/(?:<[^<>]*>)+$/, "");
  const fin = suite.replace(/^(?:<[^<>]*>|[\s«"“(])+/u, "");
  if (COURANTES.test(debut)) return true;
  if (MIN_MAX.test(debut)) return o.minMaxToujours === true || !/^\p{Lu}/u.test(fin);
  return TEXTE_DE_LOI.test(debut) && /^\p{Nd}/u.test(fin);
}

/** Découpe au `separateur` (l'espace entre deux phrases), sans couper après une abréviation. */
export function decouperEnPhrases(
  texte: string,
  separateur: RegExp,
  options: OptionsDecoupe = {},
): string[] {
  // Le séparateur est capturé : une phrase recollée garde son espace d'origine.
  const morceaux = texte.split(new RegExp(`(${separateur.source})`, separateur.flags));
  const sortie = [morceaux[0] ?? ""];
  for (let i = 1; i < morceaux.length; i += 2) {
    const avant = sortie[sortie.length - 1]!;
    const suite = morceaux[i + 1] ?? "";
    if (nePasCouper(avant, suite, options))
      sortie[sortie.length - 1] = `${avant}${morceaux[i]}${suite}`;
    else sortie.push(suite);
  }
  return sortie;
}
