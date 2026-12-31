/**
 * Phrase qui dit seulement de quoi est fait le calcul, le tableau ou l'exemple de SA section : ce
 * n'est pas un fait à sourcer. Forme FERMÉE (sujet et verbe) ; au moindre doute, elle reste
 * contrôlée. Module PUR.
 */
import { motifsAutorite } from "../../fact-check/autorites-sans-source";
import { marquerBlocsExemple } from "./chiffres-admis";
import { nombresDe } from "./nombres";
import { normaliserTitre } from "./structure-hn";

const FORME =
  /^(?:(?:le|ce) (?:calcul|tableau)|(?:l['’]|cet )exemple|(?:les|ces) hypothèses) (?:ne |n['’])?(?:(?:suppose|compte|inclut|inclue?n|comprend|comprenne|intègre|retient|retienne|prévoit|prévoie|porte|chiffre|ajoute|repose|ignore|exclut|exclue|couvre)(?:nt|t)?|(?:tient|tiennent) (?:pas )?compte|(?:prend|prennent) (?:pas )?en compte|(?:laisse|laissent) de côté)(?![\p{L}])/iu;
/** Promesse, résultat, client, mesure, nombre, généralité, obligation, attribution ou déduction : la phrase dit autre chose. */
const DIT_AUTRE_CHOSE =
  /(?<![\p{L}])(?:gagn\p{L}*|gains?|garant\p{L}*|résultats?|économi\p{L}*|rentab\p{L}*|augment\p{L}*|rédui\p{L}*|bénéfic\p{L}*|clients?|tous|toutes|toujours|jamais|la plupart|souvent|généralement|en général|en moyenne|marché|secteur\p{L}*|pme|tpe|entreprises?|artisans?|dirigeante?s?|doit|doivent|oblig\p{L}*|lois?|légal\p{L}*|prouv\p{L}*|montr\p{L}*|démontr\p{L}*|confirm\p{L}*|promet\p{L}*|assur\p{L}*|certifi\p{L}*|meilleur\p{L}*|selon|d['’]après|études?|sources?|donc|car|suppose(?:nt)? qu\p{L}*|réel\p{L}*|vécu\p{L}*|constat\p{L}*|mesur\p{L}*|observ\p{L}*|nous|notre|nos|accompagn\p{L}*|productivité|baiss\p{L}*|hauss\p{L}*|doubl\p{L}*|tripl\p{L}*|divis\p{L}*|moitié|rapid\p{L}*|officiel\p{L}*|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante\p{L}*|cents?|mille|milliers?|millions?|dizaines?|douzaines?|quinzaine|centaines?|demi\p{L}*|quart|tiers)(?![\p{L}])/iu;
const MOTS_MAX = 20;

const nu = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function phraseSurLExemple(
  bodyHtml: string,
  phrase: string,
  editeurs: ReadonlyArray<string | null | undefined> = [],
): boolean {
  const t = phrase.replace(/\s+/g, " ").trim();
  const bas = t.toLowerCase();
  if (
    !FORME.test(t) ||
    DIT_AUTRE_CHOSE.test(t) ||
    /[;:%€]|\p{N}/u.test(t) ||
    /\p{Lu}/u.test(t.slice(1)) ||
    t.split(" ").length > MOTS_MAX ||
    nombresDe(t).length > 0 ||
    motifsAutorite(t).length > 0 ||
    editeurs.some((e) => e && bas.includes(e.toLowerCase()))
  )
    return false;
  const cherche = ` ${normaliserTitre(t)} `;
  const porteuses = bodyHtml
    .split(/(?=<h2[\s>])/i)
    .filter((s) => ` ${normaliserTitre(nu(s))} `.includes(cherche));
  return (
    porteuses.length > 0 &&
    porteuses.every((s) =>
      marquerBlocsExemple(s.split(/(?=<(?:p|li|td|h2|h3)[\s>])/i), editeurs).some(Boolean),
    )
  );
}
