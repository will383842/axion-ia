/**
 * Retire du texte public les parenthèses qui citent un document interne d'Axion-IA que le
 * lecteur ne peut pas ouvrir : « (source : Axion-IA — Livrables audit type 2026) ».
 *
 * Fonction pure, serveur uniquement. Accepte du HTML, du markdown ou du texte brut.
 * Analyseur en deux temps, sans regex sur le texte entier :
 *  1. on repère chaque parenthèse hors balise et hors lien, on normalise son contenu (entités,
 *     tirets, espaces, balises de mise en forme) et `estMentionInterne` décide ;
 *  2. on retire la plage, puis on recolle : une seule règle d'espace, qui regarde le caractère
 *     VISIBLE de chaque côté (balises de mise en forme traversées).
 *
 * Deux façons d'être une mention interne :
 *  - l'intitulé est celui d'un document de la kb, comparé SANS année ni version ;
 *  - sinon (document hors kb) : il commence par un nom de document (`NOM_DE_DOCUMENT`) avec une
 *    majuscule, et porte une année ou une version, ou bien le marqueur « source ».
 * Jamais retirés : « (source : INSEE) », « (source : Axion-IA) », « (Axion-IA, fondée en 2023) »,
 * un attribut, le texte d'un lien. Laissé tel quel : une mention hors parenthèses.
 */
import { intitulesDocumentsInternes } from "./intitules-documents-internes";

/** Longueur maximale d'une parenthèse examinée : borne le temps de calcul. */
const PORTEE = 400;
const TITRE_MAX = 80;

const ENTITES: Record<string, string> = {
  nbsp: " ",
  mdash: "-",
  ndash: "-",
  hyphen: "-",
  minus: "-",
  rsquo: "'",
  apos: "'",
  amp: "&",
  eacute: "é",
  Eacute: "É",
  egrave: "è",
  agrave: "à",
  ecirc: "ê",
};

/** Contenu de parenthèse → texte comparable : sans balise, tirets « - », espaces simples. */
export function normaliser(brut: string): string {
  return brut
    .replace(/<[^<>]*>/g, "")
    .replace(/&(?:#[xX]([0-9a-fA-F]{1,6})|#(\d{1,7})|([a-zA-Z]{2,8}));/g, (tout, hex, dec, nom) => {
      if (nom) return ENTITES[nom as string] ?? tout;
      const code = hex ? parseInt(hex as string, 16) : Number(dec);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : tout;
    })
    .normalize("NFC")
    .replace(/[\u00ad\u200b\u2060*_]/g, "")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const MARQUEUR = /^sources?( internes?)? ?: ?/i;
const AXION = /^axion[ -]{0,3}ia(?:\.com)? ?[-,;:] ?/i;
const ANNEE_OU_VERSION = /[ ,-]+(?:(?:19|20)\d{2}|v ?\d+(?:\.\d+)*)$/i;
/** « lancé en 2025 », « depuis 2024 » : une phrase, pas le millésime d'un document. */
const DATE_DE_PHRASE =
  / (?:en|depuis|dès|fin|début|courant|mi|avant|après|[a-zéû]+ier|mars|avril|mai|juin|juillet|août|[a-zé]+bre) ?-?(?:19|20)\d{2}$/i;
/**
 * Premiers mots d'un intitulé de document de travail. Volontairement absents : étude, enquête,
 * rapport, baromètre, observatoire, livre blanc (publications que le lecteur peut trouver).
 */
const NOM_DE_DOCUMENT =
  /^(?:bilan|cahier des charges|catalogue|charte|documentation|dossier|fiche|grille|guide|livrables?|manuel|modalités|modèle|module|méthode|méthodologie|note|offre|plan|politique|processus|procédure|programme|protocole|référentiel|reporting|retours|standards|support|trame)(?![\p{L}\p{N}])/iu;

/** « (Axion-IA — La Journée IA) » sans « source » ni année : le nom d'une offre, on garde. */
const NOM_D_OFFRE = /^(?:la |offre |programme |service |zones )/i;

/** Ce qui suit l'intitulé annonce une autre source (« / INSEE », « et la CNIL », « (INSEE) »). */
const AUTRE_SOURCE =
  /[,;:/&+()]| - | (?:et|avec|ainsi que) (?:de |d')?(?:l'|la |le |les )?\p{Lu}|d'après | selon /u;

/** Intitulé sans année ni version, en minuscules : « Livrables audit type 2026 » → « livrables audit type ». */
function noyau(titre: string): string {
  return titre.replace(ANNEE_OU_VERSION, "").replace(ANNEE_OU_VERSION, "").toLowerCase();
}

let connusCache: ReadonlySet<string> | undefined;
function connus(): ReadonlySet<string> {
  connusCache ??= new Set(intitulesDocumentsInternes().map((t) => noyau(normaliser(t))));
  return connusCache;
}

/** `source` / `interne` : marqueurs hérités du début de la parenthèse (« sources : A ; B »). */
export function estMentionInterne(texte: string, source = false, interne = false): boolean {
  const m = MARQUEUR.exec(texte);
  if (m) {
    source = true;
    interne = interne || m[1] !== undefined;
    texte = texte.slice(m[0].length);
  }
  const a = AXION.exec(texte);
  if (!a && !interne) return false;
  const titre = a ? texte.slice(a[0].length) : texte;
  if (titre.length < 4 || titre.length > TITRE_MAX) return false;
  const date = ANNEE_OU_VERSION.test(titre) && !DATE_DE_PHRASE.test(titre);
  const document = NOM_DE_DOCUMENT.test(titre);
  const majuscule = /^\p{Lu}/u.test(titre);
  if (connus().has(noyau(titre))) return source || date || (majuscule && !NOM_D_OFFRE.test(titre));
  // Une autre source dans la même parenthèse (« …, INSEE », « … et l'INSEE ») : on garde tout.
  if (AUTRE_SOURCE.test(titre.replace(ANNEE_OU_VERSION, ""))) return false;
  return document && majuscule && (date || (source && !DATE_DE_PHRASE.test(titre)));
}

const MISE_EN_FORME = /<(\/?)(?:em|strong|i|b|u|small|span|mark)(?:\s[^<>]*)?>/gi;
/** Vrai si le contenu n'a aucune balise, ou seulement de la mise en forme ouverte ET fermée dedans. */
function balisesSures(contenu: string): boolean {
  if (!contenu.includes("<")) return true;
  let niveau = 0;
  let orpheline = false;
  const reste = contenu.replace(MISE_EN_FORME, (_t, fin: string) => {
    niveau += fin ? -1 : 1;
    if (niveau < 0) orpheline = true; // « mot (</em>… » : la balise s'ouvre hors de la parenthèse
    return "";
  });
  return niveau === 0 && !orpheline && !/<[a-z/!]/i.test(reste);
}

/** « (sources : INSEE ; Axion-IA — X) » → « (sources : INSEE) ». `null` : rien à changer. */
function sansSegmentsInternes(contenu: string): string | null {
  if (!contenu.includes(";") || contenu.includes("<")) return null;
  // Un « ; » de fin d'entité (« &nbsp; ») ne sépare rien.
  const segments = contenu.split(/(?<!&#?[a-zA-Z0-9]{1,8});/);
  if (segments.length < 2) return null;
  const marque = MARQUEUR.exec(normaliser(contenu));
  const gardes = segments.filter(
    (s) => !estMentionInterne(normaliser(s), marque !== null, marque?.[1] !== undefined),
  );
  if (gardes.length === segments.length) return null;
  if (gardes.length === 0) return "";
  const texte = gardes.join(";").replace(/^(?:\s|&nbsp;)+|(?:\s|&nbsp;)+$/g, "");
  // Le premier segment portait « source : » : on le remet devant ce qui reste.
  const prefixe =
    gardes[0] !== segments[0] && marque ? contenu.slice(0, contenu.indexOf(":") + 1) : "";
  return prefixe ? `${prefixe} ${texte}` : texte;
}

/** Index de la parenthèse fermante associée, ou -1 au-delà de PORTEE. */
function fermante(t: string, debut: number): number {
  let niveau = 0;
  const limite = Math.min(t.length, debut + PORTEE);
  for (let k = debut; k < limite; k++) {
    const c = t.charCodeAt(k);
    if (c === 40) niveau++;
    else if (c === 41 && --niveau === 0) return k;
  }
  return -1;
}

const ESPACE_AVANT = /(?:[ \t\u00a0\u202f]|&nbsp;|&#160;|&#8239;|&#x(?:a0|202f);)$/i;
const ESPACE_APRES = /(?:[ \t\u00a0\u202f]|&nbsp;|&#160;|&#8239;|&#x(?:a0|202f);)/iy;
const BALISE_AVANT = /<(\/?)([a-z][a-z0-9]*)(?:\s[^<>]*)?>$/i;
const BALISE_APRES = /<(\/?)([a-z][a-z0-9]*)(?:\s[^<>]{0,300})?>/iy;
const EN_LIGNE = /^(?:a|abbr|b|cite|code|del|em|i|ins|mark|q|s|small|span|strong|sub|sup|u)$/i;
const VIDABLE = /^(?:b|em|i|li|mark|p|small|span|strong|u)$/i;

function avant(
  re: RegExp,
  t: string,
  fin: number,
  portee: number,
  min = 0,
): RegExpExecArray | null {
  return re.exec(t.slice(Math.max(min, fin - portee), fin));
}
function apres(re: RegExp, t: string, debut: number): RegExpExecArray | null {
  re.lastIndex = debut;
  return re.exec(t);
}

/** Caractère visible voisin, balises de mise en forme traversées ; "" = bord, bloc ou espace. */
function voisinAvant(t: string, i: number): string {
  for (let b: RegExpExecArray | null; (b = avant(BALISE_AVANT, t, i, 320)); i = i - b[0].length) {
    if (!EN_LIGNE.test(b[2]!)) return "";
  }
  return i === 0 || /\s/.test(t[i - 1]!) || avant(ESPACE_AVANT, t, i, 8) ? "" : t[i - 1]!;
}
function voisinApres(t: string, i: number): string {
  for (let b: RegExpExecArray | null; (b = apres(BALISE_APRES, t, i)); i = i + b[0].length) {
    if (!EN_LIGNE.test(b[2]!)) return "";
  }
  return i >= t.length || /\s/.test(t[i]!) || apres(ESPACE_APRES, t, i) ? "" : t.slice(i, i + 2);
}

/**
 * Dernier caractère visible du même bloc, espaces et saut de ligne simple traversés ;
 * "" = début de bloc, ligne vide, `<br>` ou mention précédente (`min`).
 */
function dernierVisible(t: string, i: number, min: number): string {
  const limite = Math.max(min, i - 2000);
  for (let sauts = 0; i > limite;) {
    if (/\s/.test(t[i - 1]!)) {
      if (t[i - 1] === "\n" && ++sauts > 1) return "";
      i--;
      continue;
    }
    const b = avant(BALISE_AVANT, t, i, 320, min);
    if (b && !EN_LIGNE.test(b[2]!)) return "";
    const saut = b ?? avant(ESPACE_AVANT, t, i, 8, min);
    if (!saut) return t[i - 1]!;
    i -= saut[0].length;
  }
  return "";
}

/** Plage à retirer, élargie aux espaces et aux balises qu'elle viderait, et le texte qui la remplace. */
function raccorder(t: string, a: number, b: number, min: number): [number, number, string] {
  let espace = "";
  let point = "";
  for (;;) {
    // Espaces HORIZONTAUX seulement : un saut de ligne autour de la mention survit.
    for (
      let e: RegExpExecArray | null;
      a > min && (e = avant(ESPACE_AVANT, t, a, 8, min));
      a -= e[0].length
    )
      espace ||= " ";
    for (let e: RegExpExecArray | null, n = 0; (e = apres(ESPACE_APRES, t, b)); b += e[0].length)
      if (n++ === 0) espace = e[0];
    const o = avant(BALISE_AVANT, t, a, 320, min);
    if (!point && t[b] === "." && !/[.\p{L}\d]/u.test(t[b + 1] ?? "")) {
      // « Fin. (mention). Suite » : le second point part avec la mention.
      if (/^[.!?…]?$/.test(dernierVisible(t, a, min))) {
        b++;
        continue;
      }
      // Sinon il termine la phrase : on le garde, collé au dernier mot.
      while (a > min && /\s/.test(t[a - 1]!)) a--;
      const ferme = o && !o[1] && VIDABLE.test(o[2]!) ? apres(BALISE_APRES, t, b + 1) : null;
      if (ferme && ferme[1] && ferme[2]!.toLowerCase() === o![2]!.toLowerCase()) {
        // « mot <em>(mention).</em> suite » : la balise ne contient plus que le point.
        point = ".";
        a -= o![0].length;
        b += 1 + ferme[0].length;
        continue;
      }
    }
    const f = o && !o[1] ? apres(BALISE_APRES, t, b) : null;
    if (!o || !f || !f[1] || o[2]!.toLowerCase() !== f[2]!.toLowerCase() || !VIDABLE.test(o[2]!))
      break;
    a -= o[0].length;
    b += f[0].length;
  }
  const d = voisinApres(t, b);
  if (point) {
    while (a > min && /\s/.test(t[a - 1]!)) a--;
    return [a, b, d ? point + espace : point];
  }
  const g = voisinAvant(t, a);
  if (!g || !d || /[([«]/.test(g) || /^(?:[,)\]…]|\.(?![\p{L}\d]))/u.test(d)) return [a, b, ""];
  // Aucun espace à l'origine (« mot(mention)suite ») : on en met un seulement entre deux mots.
  return [a, b, espace || (/^[\p{L}\d]/u.test(d) ? " " : "")];
}

// Lien markdown [texte](url "titre") : intact, comme un <a>.
const LIEN_MD = /\[[^[\]]{0,300}\]\([^()\s]{0,2000}(?:\s+"[^"]{0,300}")?\)/y;

export function sansDocumentsInternes(html: string): string {
  if (!html || !html.includes("(") || !/axion|interne/i.test(html)) return html;

  // 1. Repérage des parenthèses à retirer (ou à alléger), hors balises et hors liens.
  const plages: Array<[number, number, string]> = [];
  const jalon = /[(<[]/g;
  let dansLien = 0;
  let dernierChevron = -2; // -2 : non calculé
  for (let j: RegExpExecArray | null; (j = jalon.exec(html));) {
    const i = j.index;
    if (j[0] === "<") {
      if (!/[a-z/!]/i.test(html[i + 1] ?? "")) continue;
      if (dernierChevron === -2) dernierChevron = html.lastIndexOf(">");
      if (i > dernierChevron) continue; // « < » jamais refermé : du texte
      const fin = html.indexOf(">", i);
      if (/^<a[\s>]/i.test(html.slice(i, i + 3))) dansLien++;
      else if (/^<\/a[\s>]/i.test(html.slice(i, i + 4))) dansLien = Math.max(0, dansLien - 1);
      jalon.lastIndex = fin + 1;
      continue;
    }
    if (j[0] === "[") {
      const lien = apres(LIEN_MD, html, i);
      if (lien) jalon.lastIndex = i + lien[0].length;
      continue;
    }
    if (dansLien > 0) continue;
    const f = fermante(html, i);
    if (f < 0) continue;
    const contenu = html.slice(i + 1, f);
    if (!/axion|interne/i.test(contenu) || !balisesSures(contenu)) continue;
    const reste =
      sansSegmentsInternes(contenu) ?? (estMentionInterne(normaliser(contenu)) ? "" : null);
    if (reste === null) continue; // parenthèse légitime : on examine celles qu'elle contient
    plages.push([i, f + 1, reste ? `(${reste})` : ""]);
    jalon.lastIndex = f + 1;
  }
  if (plages.length === 0) return html;

  // 2. Reconstruction : deux mentions qui se suivent sont retirées ensemble.
  let sortie = "";
  let curseur = 0;
  for (let k = 0; k < plages.length; k++) {
    const [a, b0, remplacement] = plages[k]!;
    let b = b0;
    let debut = a;
    let texte = remplacement;
    if (!texte) {
      for (let s = plages[k + 1]; s && !s[2] && s[0] - b < 20; s = plages[k + 1]) {
        if (!/^(?:\s|&nbsp;)*$/.test(html.slice(b, s[0]))) break;
        b = s[1];
        k++;
      }
      [debut, b, texte] = raccorder(html, a, b, curseur);
    }
    sortie += html.slice(curseur, debut) + texte;
    curseur = b;
  }
  return sortie + html.slice(curseur);
}
