/**
 * Comparaisons du collecteur de faits (R3) quand un MÊME contenu est écrit autrement : mise en forme de
 * la page, date, nombre. Module pur. Rien ici n'accepte un contenu différent : un chiffre, un mot, une
 * date ou une unité qui change fait toujours échouer la comparaison.
 */

import { MOIS_ANGLAIS, MOIS_FRANCAIS } from "./mois";

const ENTITES: Readonly<Record<string, string>> = {
  nbsp: " ",
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  euro: "€",
};

/** Une marque retirée entre deux chiffres laisse une espace : deux nombres ne se recollent jamais. */
function retirer(texte: string, motif: RegExp): string {
  return texte.replace(motif, (marque: string, ...args: unknown[]) => {
    const position = args.find((a): a is number => typeof a === "number") ?? 0;
    const avant = texte[position - 1] ?? "";
    const apres = texte[position + marque.length] ?? "";
    return /\d/.test(avant) && /\d/.test(apres) ? " " : "";
  });
}

/** Texte tel qu'il se lit : sans balise, lien, gras ni guillemet ; espaces et tirets unifiés, minuscules. */
export function texteVisible(brut: string): string {
  let t = brut.normalize("NFC");
  t = retirer(t, /[\u00AD\u200B-\u200D\u2060\uFEFF]/g);
  t = t
    .replace(/&(nbsp|amp|quot|apos|lt|gt|euro);/gi, (_m, n: string) => ENTITES[n.toLowerCase()]!)
    .replace(/&#(?:39|x27);/gi, "'");
  // Lien ou image markdown : seul le libellé se lit.
  t = t.replace(/!?\[([^[\]]*)\]\([^()\s]*(?:\s+"[^"]*")?\)/g, "$1");
  t = retirer(t, /<\/?(?:a|abbr|b|em|i|mark|small|span|strong|sub|sup|u)(?:\s[^<>]*)?>/gi);
  t = t.replace(/<\/?[a-z][^<>]*>/gi, " ");
  t = retirer(t, /\*+|__+|`+/g);
  t = t.replace(/^[ \t]*#{1,6}[ \t]+/gm, " ").replace(/\|/g, " ");
  t = t
    .replace(/[\u2018\u2019\u201B\u02BC\u2032´]/g, "'")
    .replace(/[\u201C\u201D\u201E\u00AB\u00BB"]/g, " ")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/…/g, "...")
    .replace(/[\s\u00A0\u2007\u2009\u202F]+/g, " ")
    .replace(/ (?=[,.;:!?](?!\d))/g, "")
    .replace(/ (?=[%€)])/g, "")
    .replace(/\( /g, "(");
  return t.trim().toLowerCase();
}

/** `fragment` figure dans `texte` sans couper un nombre à l'un de ses bords. */
export function contientSansCouperNombre(texte: string, fragment: string): boolean {
  if (fragment === "") return false;
  for (let i = texte.indexOf(fragment); i >= 0; i = texte.indexOf(fragment, i + 1)) {
    const debut = texte.slice(Math.max(0, i - 2), i);
    const fin = texte.slice(i + fragment.length, i + fragment.length + 2);
    const coupeAvant = /^\d/.test(fragment) && /\d[ .,]?$/.test(debut);
    const coupeApres = /\d$/.test(fragment) && /^[ .,]?\d/.test(fin);
    if (!coupeAvant && !coupeApres) return true;
  }
  return false;
}

/**
 * L'extrait se lit-il mot pour mot, d'un seul tenant, dans la page ? Seuls les points de suspension
 * placés aux BORDS (phrase abrégée par le modèle) sont retirés ; au milieu, ils font échouer.
 */
export function extraitLisibleDansPage(extrait: string, page: string, minimum: number): boolean {
  const e = texteVisible(extrait)
    .replace(/^(?:\[?\.{3}\]?\s*)+/, "")
    .replace(/(?:\s*\[?\.{3}\]?)+$/, "");
  return e.length >= minimum && contientSansCouperNombre(texteVisible(page), e);
}

/**
 * La date COMPLÈTE annoncée (AAAA-MM-JJ) figure-t-elle sur la page, sous une forme écrite courante ?
 * Jour, mois et année doivent tous correspondre : preuve plus forte que l'année seule.
 */
export function dateCompleteDansPage(iso: string, page: string): boolean {
  const [an, mm, jj] = iso.split("-");
  if (!an || !mm || !jj) return false;
  const [m, j] = [Number(mm), Number(jj)];
  const fr = MOIS_FRANCAIS[m - 1];
  const en = MOIS_ANGLAIS[m - 1];
  if (!fr || !en) return false;
  const J = `0?${j}`;
  const M = `0?${m}`;
  const nomFr = `(?:${fr.join("|")})\\.?`;
  const nomEn = `(?:${en.join("|")})\\.?`;
  return new RegExp(
    `(?<![\\p{L}\\d])(?:${[
      `${an}(?<s1>[-/.])${mm}\\k<s1>${jj}`,
      `${J}(?<s2>[-/.])${M}\\k<s2>${an}`,
      `${J}(?:er)? ${nomFr} ${an}`,
      `${J}(?:st|nd|rd|th)? ${nomEn},? ${an}`,
      `${nomEn} ${J}(?:st|nd|rd|th)?,? ${an}`,
    ].join("|")})(?!\\d)`,
    "u",
  ).test(texteVisible(page));
}
