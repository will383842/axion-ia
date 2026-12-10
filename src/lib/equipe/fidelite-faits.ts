/**
 * Lot 10 (plan « Ma page web ») : contrôle de FIDÉLITÉ déterministe. Un fait daté (année, mois), chiffré (nombre)
 * ou nommé (nom propre) qui figure dans un texte rédigé mais dans AUCUNE réponse de la personne est un fait
 * inventé : code majeur, la proposition n'est pas retenue. Code pur : aucun réseau, aucune base, aucun journal.
 * Limite assumée : les nombres écrits en lettres (« trois ans ») ne sont pas lus ; le contrôle par le modèle
 * (`faits_ajoutes`) reste le second filet.
 */

const MOIS = [
  "janvier",
  "fevrier",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "aout",
  "septembre",
  "octobre",
  "novembre",
  "decembre",
] as const;

/** Mots qui peuvent s'écrire avec une majuscule sans être un fait de la personne. */
const NEUTRES = new Set([
  "ia",
  "axion-ia.com",
  "axion-ia",
  "axion",
  "com",
  "collaborateurs",
  "equipe",
]);

export function normaliser(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’‘]/g, "'").toLowerCase();
}

/** Nombres du texte, séparateurs de milliers et virgule décimale ramenés à une forme unique (« 1 200 » = « 1200 »). */
function nombres(texte: string): string[] {
  const t = texte.replace(/(\d)[\s  .](?=\d{3}\b)/g, "$1");
  return (t.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(",", "."));
}

/** Noms propres : mot à majuscule qui ne commence pas une phrase (les sigles en capitales sont ignorés). */
function nomsPropres(texte: string): string[] {
  const r: string[] = [];
  for (const m of texte.matchAll(/\p{Lu}[\p{L}\p{M}-]{2,}/gu)) {
    const mot = m[0];
    if (mot === mot.toUpperCase()) continue;
    const i = m.index ?? 0;
    if (i > 0 && /\p{L}/u.test(texte[i - 1]!)) continue;
    let j = i - 1;
    while (j >= 0 && /[\s"«(]/.test(texte[j]!)) j--;
    if (j < 0 || /[.!?:\n]/.test(texte[j]!) || texte[i - 1] === "\n") continue;
    r.push(mot);
  }
  return r;
}

export interface OptionsFaits {
  /** Mots autorisés sans figurer dans les réponses (prénom, ville, secteurs : donnés par la fiche). */
  readonly permis?: ReadonlyArray<string>;
}

/** Les faits datés, chiffrés ou nommés de `texte` (formes normalisées, sans doublon). */
export function faitsDe(texte: string, options: OptionsFaits = {}): string[] {
  const permis = new Set<string>();
  for (const p of options.permis ?? [])
    for (const w of normaliser(p).split(/[\s,]+/)) if (w) permis.add(w);
  const faits = new Set<string>();
  for (const n of nombres(texte)) faits.add(n);
  const nt = normaliser(texte);
  for (const m of MOIS) if (new RegExp(`\\b${m}\\b`).test(nt) && m !== "mai") faits.add(m);
  // « mai » n'est un fait daté que précédé d'une préposition de date (« en mai », « depuis mai »).
  if (/\b(?:en|de|d'|depuis|fin|debut|mi|jusqu'en) ?mai\b/.test(nt)) faits.add("mai");
  for (const nom of nomsPropres(texte)) {
    const n = normaliser(nom);
    if (NEUTRES.has(n) || permis.has(n)) continue;
    faits.add(n);
  }
  return [...faits];
}

/**
 * Faits d'un texte rédigé absents de toutes les réponses de la personne. Vide : le texte est fidèle sur ce point.
 * Un fait présent dans les réponses (même ailleurs que dans la section) n'est jamais signalé.
 */
export function faitsAbsentsDesReponses(
  texte: string,
  reponses: ReadonlyArray<string>,
  options: OptionsFaits = {},
): string[] {
  const corpus = normaliser(reponses.join("\n"));
  const nombresConnus = new Set(nombres(reponses.join("\n")));
  return faitsDe(texte, options).filter((f) => {
    if (/^\d/.test(f)) return !nombresConnus.has(f);
    return !new RegExp(
      `(?<![\\p{L}\\d])${f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\d])`,
      "u",
    ).test(corpus);
  });
}
