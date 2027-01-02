/**
 * La phrase STRICTE qui relit une ligne du tableau d'un exemple chiffré (module pur). Liste de mots
 * PERMIS : la phrase suit, du premier au dernier signe, l'une de ces deux formes, et rien d'autre.
 *  A. [Dans cet exemple, ] la ligne « LIGNE » donne|affiche|indique MONTANT dans la colonne
 *     « COLONNE »[, contre MONTANT dans la colonne « COLONNE »].
 *  B. [Dans cet exemple, ] dans la colonne « COLONNE », la ligne « LIGNE » donne|affiche|indique
 *     MONTANT[, contre MONTANT dans la colonne « COLONNE »].
 * LIGNE et COLONNE sont les libellés du tableau, MONTANT la cellule à leur croisement. Les gardes
 * (source, prix maison, nature sensible…) sont tenues par l'appelant, `blocs-exemple.ts`.
 */

import { marquerBlocsHypotheses, nombresSitues } from "./nombres";

/** Les SEULES marques internes de la chaîne (apports B07) : ce n'est pas du texte. */
export const sansMarques = (html: string): string =>
  html.replace(/<!--(?:apport:[A-D]|\/apport)-->/g, "");

/** Seules de vraies balises sont ôtées : un « < » écrit dans le texte reste, et casse la forme. */
export const normaliserExemple = (html: string): string =>
  sansMarques(html)
    .replace(/<\/?[a-z][^<>]*>/gi, " ")
    .replace(/&nbsp;/g, " ")
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .replace(/[‘’]/g, "'")
    .replace(/« ?/g, '"')
    .replace(/ ?»/g, '"')
    .trim()
    .toLocaleLowerCase("fr");

export interface TableauStrict {
  readonly colonnes: ReadonlyArray<string>;
  readonly lignes: ReadonlyArray<{ nom: string; cellules: ReadonlyArray<string> }>;
}

/** Le dernier tableau, s'il se lit sans doute : une ligne d'en-têtes, aucune cellule fusionnée. */
export function lireTableauStrict(html: string): TableauStrict | null {
  const bas = html.toLowerCase();
  const debut = bas.lastIndexOf("<table");
  const fin = bas.indexOf("</table>", debut);
  if (debut < 0 || fin < 0) return null;
  const table = sansMarques(html.slice(debut, fin));
  if (table.includes("<!--") || /(?:col|row)span/i.test(table)) return null;
  const rangs = table
    .split(/<tr(?=[\s>])/i)
    .slice(1)
    .map((rang) => {
      const morceaux = rang.split(/<t([hd])(?=[\s>])/i);
      const cases: string[] = [];
      let entete = true;
      for (let i = 1; i < morceaux.length; i += 2) {
        if (morceaux[i]!.toLowerCase() === "d") entete = false;
        const contenu = morceaux[i + 1]!;
        cases.push(normaliserExemple(contenu.slice(contenu.indexOf(">") + 1)));
      }
      return { entete, cases };
    });
  const entetes = rangs.filter((r) => r.entete && r.cases.length > 0);
  if (entetes.length !== 1) return null;
  const colonnes = entetes[0]!.cases.slice(1);
  const lignes = rangs
    .filter((r) => !r.entete && r.cases.length === colonnes.length + 1)
    .map((r) => ({ nom: r.cases[0]!, cellules: r.cases.slice(1) }));
  return { colonnes, lignes };
}

/** Rang du libellé recopié en entier, ou sans sa parenthèse finale s'il n'y en a qu'un ainsi. */
function rangDe(cite: string, libelles: ReadonlyArray<string>): number {
  const voulu = cite.trim();
  const rangs = (noms: ReadonlyArray<string>) => noms.flatMap((n, i) => (n === voulu ? [i] : []));
  let trouves = rangs(libelles);
  if (trouves.length === 0) trouves = rangs(libelles.map((l) => l.replace(/ ?\([^()]*\)$/, "")));
  return trouves.length === 1 ? trouves[0]! : -1;
}

/** Une cellule chiffrée : un nombre et son unité, aucun autre mot. */
const MONTANT =
  /^[+\-−–]?\d[\d ]*(?:,\d+)? ?(?:%|(?:€|k€|m€)(?: (?:ht|ttc))?|h|heures?|jours?|minutes?|pièces?|lots?|unités?)?$/u;
/** Espaces et signe moins écrits comme on veut ; la valeur et l'unité, exactes. */
const compact = (m: string): string => m.replace(/ /g, "").replace(/[−–]/g, "-");

const DEBUT = "^(?:dans cet exemple, )?";
const NOM = '"([^"]{1,200})"';
const VERBE = "(?:donne|affiche|indique)";
const VALEUR = '([^"]{1,40}?)';
const SUITE = `(?:, contre ${VALEUR} dans la colonne ${NOM})?\\.$`;
const FORME_A = new RegExp(
  `${DEBUT}la ligne ${NOM} ${VERBE} ${VALEUR} dans la colonne ${NOM}${SUITE}`,
  "u",
);
const FORME_B = new RegExp(
  `${DEBUT}dans la colonne ${NOM}, la ligne ${NOM} ${VERBE} ${VALEUR}${SUITE}`,
  "u",
);

/** `paragraphe` est-il tout entier une phrase de forme A ou B, juste pour le tableau de `html` ? */
export function estPhraseStricte(paragraphe: string, html: string): boolean {
  const phrase = normaliserExemple(paragraphe);
  if (phrase.length > 1000) return false;
  const a = FORME_A.exec(phrase);
  const b = a === null ? FORME_B.exec(phrase) : null;
  const lu = a ?? b;
  const tableau = lireTableauStrict(html);
  if (lu === null || tableau === null) return false;
  const [, x = "", y = "", z = "", autre, colonneAutre] = lu;
  // A : ligne, montant, colonne ; B : colonne, ligne, montant.
  const [ligne, montant, colonne] = a !== null ? [x, y, z] : [y, z, x];
  const rang = rangDe(
    ligne,
    tableau.lignes.map((l) => l.nom),
  );
  const cellules = tableau.lignes[rang]?.cellules;
  if (cellules === undefined) return false;
  const juste = (dit: string, nom: string): number => {
    const i = rangDe(nom, tableau.colonnes);
    const cellule = cellules[i] ?? "";
    return MONTANT.test(cellule) && compact(cellule) === compact(dit) ? i : -1;
  };
  const premiere = juste(montant, colonne);
  if (premiere < 0) return false;
  if (autre === undefined) return true;
  const seconde = juste(autre, colonneAutre ?? "");
  return seconde >= 0 && seconde !== premiere;
}

/** Montants en euros écrits dans une cellule d'exemple de la section (« valeur|unité »). */
export function montantsDesCellules(segments: ReadonlyArray<string>): Set<string> {
  const bloc = marquerBlocsHypotheses(segments).flatMap((h, k) => (h ? [segments[k]!] : []));
  const cellules = lireTableauStrict(bloc.join(""))?.lignes.flatMap((l) => l.cellules) ?? [];
  return new Set(
    cellules
      .filter((c) => MONTANT.test(c))
      .flatMap((c) => nombresSitues(c))
      .flatMap((n) => {
        const unite = n.cle.replace(/^[\d.]+/, "");
        return unite.includes("€") ? [`${n.valeur}|${unite}`] : [];
      }),
  );
}
