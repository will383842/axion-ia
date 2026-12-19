/**
 * Retire du texte public les parenthèses qui citent un document interne d'Axion-IA que le
 * lecteur ne peut pas ouvrir : « (source : Axion-IA — Livrables audit type) »,
 * « (source interne : Livrables audit type) », « (Axion-IA — Catalogue formations 2026) »,
 * « (source : Axion-IA, Méthodologie implémentations 2026) ».
 *
 * Fonction pure, serveur uniquement (aucun octet de JS navigateur). Accepte du HTML ou du
 * texte brut (description, résumé, flux RSS, markdown).
 *
 * Deux motifs, dans UNE parenthèse sans autre parenthèse ni balise :
 *  1. l'intitulé est l'un de ceux des fichiers kb (`intitulesDocumentsInternes`), avec ou sans
 *     année / version, préfixé par « source : », « source interne : » et/ou « Axion-IA — » ;
 *  2. repli : « Axion-IA <séparateur> Nom de document … année ou vN » (absent de la kb ; majuscule
 *     initiale, 60 caractères au plus).
 * Jamais : « (source : INSEE) », « document interne » au sens du client, une balise, un attribut,
 * le texte d'un lien.
 *
 * Variantes tolérées : tirets U+2010 à U+2015, espaces insécables (U+00A0, U+202F), entités
 * &nbsp; &#160; &#8209; &#8211; &#8212; &mdash; &ndash; etc.
 */
import { intitulesDocumentsInternes } from "./intitules-documents-internes";

const ESP = String.raw`(?:[\s\u00a0\u202f]|&nbsp;|&#0*160;|&#x0*a0;|&#0*8239;)`;
const TIRET = String.raw`(?:[\u2010-\u2015\u2212-]|&(?:mdash|ndash|hyphen|minus);|&#0*(?:8208|8209|8210|8211|8212|8213|8722|45);|&#x0*(?:2010|2011|2012|2013|2014|2015|2212|2d);)`;
const APOS = String.raw`(?:['\u2019\u02bc]|&#0*(?:39|8217);|&apos;|&rsquo;|&#x0*(?:27|2019);)`;
const AXION = `Axion${TIRET}IA`;
const SEP = `${ESP}*(?:${TIRET}|[,;:])${ESP}*`;
const PREFIXE_SOURCE = `(?:sources?(?:${ESP}+interne)?${ESP}*:${ESP}*)`;

function echapper(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

/** Un intitulé littéral → motif tolérant (espaces, tirets, apostrophes typographiques). */
function motifIntitule(titre: string): string {
  return titre
    .split(/(\s+|[\u2010-\u2015-]+|['\u2019])/)
    .map((p) => {
      if (/^\s+$/.test(p)) return `${ESP}+`;
      if (/^[\u2010-\u2015-]+$/.test(p)) return TIRET;
      if (/^['\u2019]$/.test(p)) return APOS;
      return echapper(p);
    })
    .join("");
}

// Espaces HORIZONTAUX seulement : un saut de ligne autour de la mention doit survivre
// (deux paragraphes ou deux puces ne fusionnent pas).
const ESP_H = String.raw`(?:[ \t\u00a0\u202f]|&nbsp;|&#0*160;|&#x0*a0;|&#0*8239;)`;
const ANNEE_OU_VERSION = String.raw`(?:\b(?:19|20)\d{2}|\b[vV]\d+(?:\.\d+)*)`;
const FIN = `${ESP}*\\)`;

let regexConnusCache: RegExp | null | undefined;
/** Intitulé kb (insensible à la casse). `null` si la kb ne fournit aucun intitulé. */
function regexConnus(): RegExp | null {
  if (regexConnusCache !== undefined) return regexConnusCache;
  const titres = intitulesDocumentsInternes().map(motifIntitule);
  if (titres.length === 0) return (regexConnusCache = null);
  const connus = `(?:${titres.join("|")})`;
  // « (source : Axion-IA — X) », « (Axion-IA — X) », « (source interne : X) », « (source : X) »
  // où X est un intitulé kb ; « (X) » nu n'est PAS retiré (aucun marqueur de source).
  const alternatives = [
    `${PREFIXE_SOURCE}?${AXION}${SEP}${connus}`,
    `sources?${ESP}+interne${ESP}*:${ESP}*(?:${AXION}${SEP})?${connus}`,
  ];
  regexConnusCache = new RegExp(
    `(${ESP_H}*)\\((?:${alternatives.join("|")})${FIN}(${ESP_H}*)`,
    "gi",
  );
  return regexConnusCache;
}

let regexRepliCache: RegExp | null = null;
/**
 * Repli : document inconnu de la kb mais de forme explicite de NOM DE DOCUMENT : après le
 * séparateur, majuscule initiale, 60 caractères au plus, année ou version en fin de parenthèse.
 * Sensible à la casse (la majuscule compte) : « (Axion-IA, fondée en 2023) », « (Axion-IA — 12
 * clients accompagnés en 2025) », « (Axion-IA, depuis 2024) » restent intacts.
 */
function regexRepli(): RegExp {
  if (regexRepliCache) return regexRepliCache;
  const axion = `[Aa]xion${TIRET}[Ii][Aa]`;
  const prefixe = `(?:[Ss]ources?(?:${ESP}+[Ii]nterne)?${ESP}*:${ESP}*)`;
  const nom = `(?=[A-ZÀ-ÖØ-Þ])[^()<>]{2,59}?${ANNEE_OU_VERSION}`;
  regexRepliCache = new RegExp(
    `(${ESP_H}*)\\(${prefixe}?${axion}${SEP}(?=[^()<>]{3,60}${FIN})${nom}${FIN}(${ESP_H}*)`,
    "g",
  );
  return regexRepliCache;
}

const BALISE_RE = /(<[^>]*>)/;
// Lien markdown [texte](url) : intact, comme un <a>.
const LIEN_MD_RE = /(\[[^\]]*\]\([^)\s]*(?:\s+"[^"]*")?\))/;

function retirerAvec(texte: string, re: RegExp): string {
  re.lastIndex = 0;
  return texte.replace(re, (tout: string, avant: string, apres: string, offset: number) => {
    const suite = texte.charAt(offset + tout.length);
    if (apres === "") return ""; // fin de nœud, saut de ligne ou ponctuation collée
    if (offset === 0) return ""; // début de nœud
    if (/[\r\n]/.test(texte.charAt(offset - 1))) return ""; // début de ligne
    if (suite === "." || suite === ",") return ""; // pas d'espace avant « . » ni « , »
    return avant || apres; // un seul espace entre les deux mots
  });
}

function retirer(texte: string): string {
  return texte
    .split(LIEN_MD_RE)
    .map((morceau, i) => {
      if (i % 2 === 1) return morceau;
      const connus = regexConnus();
      const r = connus ? retirerAvec(morceau, connus) : morceau;
      return retirerAvec(r, regexRepli());
    })
    .join("");
}

export function sansDocumentsInternes(html: string): string {
  if (!html || !html.includes("(")) return html;
  let dansLien = 0;
  return html
    .split(BALISE_RE)
    .map((morceau) => {
      if (morceau.startsWith("<")) {
        if (/^<a\b/i.test(morceau)) dansLien += 1;
        else if (/^<\/a\s*>/i.test(morceau)) dansLien = Math.max(0, dansLien - 1);
        return morceau;
      }
      return dansLien > 0 ? morceau : retirer(morceau);
    })
    .join("");
}
