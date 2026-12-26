/**
 * Guides piliers et H1 du modèle, derrière `CONTENU_GUIDES_H1_V1` (issue #4947, PR A).
 * Éteint par défaut : les générateurs rendent alors la même sortie qu'avant, à l'octet près.
 */

import { normaliserTitre } from "../quality/outline-validator";

/** Attribut posé sur le `<h2>` de chaque étape d'un guide généré (lu par la page, PR B). */
export const MARQUEUR_ETAPE_GUIDE = 'data-section="etape-guide"';

/** Lu à chaque appel ; seule la valeur exacte `true` allume. */
export function guidesH1V1Allume(): boolean {
  return process.env.CONTENU_GUIDES_H1_V1 === "true";
}

// Tout ce qui suit parcourt le texte en temps linéaire : le HTML du modèle n'est pas sûr, et une
// expression à retour arrière prendrait des minutes sur des balises jamais fermées.

/** Positions de chaque correspondance d'une expression sans retour arrière. */
function positions(html: string, motif: RegExp): Array<{ debut: number; fin: number }> {
  return [...html.matchAll(motif)].map((m) => ({ debut: m.index, fin: m.index + m[0].length }));
}

/** Premier élément situé à `depuis` ou après, dans une liste triée ; `undefined` sinon. */
function premierDepuis<T extends { debut: number }>(liste: T[], depuis: number): T | undefined {
  let bas = 0;
  let haut = liste.length;
  while (bas < haut) {
    const milieu = (bas + haut) >> 1;
    if (liste[milieu]!.debut < depuis) bas = milieu + 1;
    else haut = milieu;
  }
  return liste[bas];
}

/**
 * Pour chaque position, le `>` qui ferme une balise lue à partir de là, ceux écrits entre
 * guillemets exceptés ; -1 s'il n'y en a pas. Calculé en une passe, de droite à gauche.
 */
function finsDeBalise(html: string): Int32Array {
  const fins = new Int32Array(html.length + 1).fill(-1);
  let double = -1;
  let simple = -1;
  for (let i = html.length - 1; i >= 0; i--) {
    const c = html[i];
    if (c === ">") fins[i] = i;
    else if (c === '"') {
      fins[i] = double === -1 ? -1 : fins[double + 1]!;
      double = i;
    } else if (c === "'") {
      fins[i] = simple === -1 ? -1 : fins[simple + 1]!;
      simple = i;
    } else fins[i] = fins[i + 1]!;
  }
  return fins;
}

/**
 * Remplace chaque H1 fermé, sans autre `<h1` à l'intérieur : un H1 non fermé n'est donc jamais
 * touché.
 */
function remplacerH1Fermes(
  html: string,
  remplacer: (attributs: string, contenu: string) => string,
): string {
  const ouvertures = positions(html, /<h1\b/gi);
  if (ouvertures.length === 0) return html;
  const fermetures = positions(html, /<\/h1\s*>/gi);
  const fins = finsDeBalise(html);
  let sortie = "";
  let copie = 0;
  for (const ouverture of ouvertures) {
    if (ouverture.debut < copie) continue;
    const chevron = fins[ouverture.fin]!;
    if (chevron === -1) continue;
    const fermeture = premierDepuis(fermetures, chevron + 1);
    if (!fermeture) continue;
    const suivante = premierDepuis(ouvertures, chevron + 1);
    if (suivante && suivante.debut < fermeture.debut) continue;
    sortie +=
      html.slice(copie, ouverture.debut) +
      remplacer(html.slice(ouverture.fin, chevron), html.slice(chevron + 1, fermeture.debut));
    copie = fermeture.fin;
  }
  return sortie + html.slice(copie);
}

/** Retire chaque bloc `<script>` ou `<style>` fermé. */
function sansScripts(html: string): string {
  const fermetures = {
    script: positions(html, /<\/script\s*>/gi),
    style: positions(html, /<\/style\s*>/gi),
  };
  let sortie = "";
  let copie = 0;
  for (const m of html.matchAll(/<(script|style)\b/gi)) {
    if (m.index < copie) continue;
    const nom = m[1]!.toLowerCase() as keyof typeof fermetures;
    const fermeture = premierDepuis(fermetures[nom], m.index + m[0].length);
    if (!fermeture) continue;
    sortie += `${html.slice(copie, m.index)} `;
    copie = fermeture.fin;
  }
  return sortie + html.slice(copie);
}

/** Remplace par `par` chaque balise dont le début correspond à `motif` (expression « sticky »). */
function sansBalises(html: string, motif: RegExp, par: string): string {
  let sortie = "";
  let copie = 0;
  for (let i = html.indexOf("<"); i !== -1; i = html.indexOf("<", i + 1)) {
    motif.lastIndex = i;
    if (!motif.test(html)) continue;
    const chevron = html.indexOf(">", i + 1);
    if (chevron === -1) break;
    sortie += html.slice(copie, i) + par;
    copie = chevron + 1;
    i = chevron;
  }
  return sortie + html.slice(copie);
}

const BALISE_DE_BLOC = /<\/?(?:p|li|ul|ol|div|h\d|br|tr|td|th|table|aside|section|blockquote)\b/iy;
const TOUTE_BALISE = /</y;

/** Entités nommées courantes d'un titre français (la casse des accents ne compte pas ici). */
const ENTITES = new Map(
  Object.entries({
    nbsp: " ",
    ensp: " ",
    emsp: " ",
    thinsp: " ",
    shy: "",
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    lsquo: "‘",
    rsquo: "’",
    sbquo: "‚",
    ldquo: "“",
    rdquo: "”",
    bdquo: "„",
    laquo: "«",
    raquo: "»",
    lsaquo: "‹",
    rsaquo: "›",
    ndash: "–",
    mdash: "—",
    hellip: "…",
    middot: "·",
    bull: "•",
    deg: "°",
    euro: "€",
    pound: "£",
    copy: "©",
    reg: "®",
    trade: "™",
    times: "×",
    divide: "÷",
    plusmn: "±",
    sect: "§",
    agrave: "à",
    aacute: "á",
    acirc: "â",
    auml: "ä",
    aelig: "æ",
    ccedil: "ç",
    egrave: "è",
    eacute: "é",
    ecirc: "ê",
    euml: "ë",
    igrave: "ì",
    iacute: "í",
    icirc: "î",
    iuml: "ï",
    ntilde: "ñ",
    ograve: "ò",
    oacute: "ó",
    ocirc: "ô",
    ouml: "ö",
    oelig: "œ",
    ugrave: "ù",
    uacute: "ú",
    ucirc: "û",
    uuml: "ü",
    yuml: "ÿ",
  }),
);

/**
 * Texte d'un titre, pour le comparer : mêmes retraits que `texteLisible` (partagée avec d'autres
 * appelants, donc laissée telle quelle), avec plus d'entités et en temps linéaire.
 */
function texteDeTitre(html: string): string {
  return sansBalises(sansBalises(sansScripts(html), BALISE_DE_BLOC, " "), TOUTE_BALISE, "")
    .replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (m, dec, hex, nom) => {
      if (dec) return String.fromCodePoint(Number(dec));
      if (hex) return String.fromCodePoint(parseInt(hex, 16));
      return ENTITES.get(String(nom).toLowerCase()) ?? m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** Forme comparable d'un titre ; `null` si elle ne peut pas être calculée (entité invalide). */
function formeComparable(html: string): string | null {
  try {
    return normaliserTitre(texteDeTitre(html));
  } catch {
    return null;
  }
}

/**
 * Traite chaque H1 écrit par le modèle avant l'assainissement (qui ne garderait que son texte nu) :
 * sans texte, le contenu intérieur reste sans titre ; répétant un des `titres` et sans image, le
 * bloc est retiré ; sinon il devient un `<h2>`, attributs et contenu gardés.
 */
export function traiterH1DuModele(
  html: string,
  titres: ReadonlyArray<string | null | undefined>,
): string {
  if (typeof html !== "string") return html;
  const attendus = new Set<string>();
  for (const titre of titres) {
    const forme = typeof titre === "string" ? formeComparable(titre) : null;
    if (forme) attendus.add(forme);
  }
  return remplacerH1Fermes(html, (attributs, contenu) => {
    const forme = formeComparable(contenu);
    // Vide : aucun texte lisible (la forme normalisée seule viderait aussi un « ??? »).
    if (forme === "" && texteDeTitre(contenu) === "") return contenu;
    if (forme && attendus.has(forme) && !/<img\b/i.test(contenu)) return "";
    return `<h2${attributs}>${contenu}</h2>`;
  });
}
