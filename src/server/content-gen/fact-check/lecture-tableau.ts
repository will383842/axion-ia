/**
 * Lecture STRICTE d'un résultat dans le tableau d'un exemple chiffré (module pur). Une phrase nomme une
 * LIGNE (« marge ») et une COLONNE (« première année ») : chacun de ses montants doit être la cellule de
 * la ligne et de la colonne citées au plus près, ou l'écart de cette cellule avec une autre de la MÊME
 * ligne. Sans ligne ou sans colonne, rien n'est admis en plus ; un montant qui contredit le tableau est
 * refusé. Un tableau sans libellés de ligne (quantités en tête de ligne) n'est pas lu ici.
 */

import { nombresSitues } from "./nombres";

/** `juste` : lu dans le tableau ; `faux` : le contredit ; `autre` : le tableau ne tranche pas. */
export type Lecture = "juste" | "faux" | "autre";

interface Cellule {
  readonly valeur: number;
  readonly unite: string;
}
interface Ligne {
  readonly nom: string;
  readonly cellules: ReadonlyArray<Cellule | null>;
}
export interface TableauLu {
  readonly colonnes: ReadonlyArray<string>;
  readonly lignes: ReadonlyArray<Ligne>;
}

/** Minuscules sans accents, apostrophes en blanc : MÊME longueur, les positions restent justes. */
const plier = (t: string): string =>
  Array.from({ length: t.length }, (_, i) =>
    /['’]/.test(t[i]!) ? " " : t[i]!.normalize("NFD")[0]!.toLowerCase()[0]!,
  ).join("");

const texteDe = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .normalize("NFKC");

/** Les mots d'un libellé, au singulier : « Années suivantes » → « annee », « suivante ». */
const motsDe = (libelle: string): string[] =>
  plier(libelle)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((m) => (m.length >= 4 ? m.replace(/[sx]$/, "") : m));

/** Positions où le libellé est écrit, mots entiers et dans l'ordre. */
function mentions(phrase: string, mots: ReadonlyArray<string>): Array<[number, number]> {
  if (mots.length === 0) return [];
  const motif = new RegExp(
    `(?<![\\p{L}\\p{N}])${mots.map((m) => `${m}[sx]?`).join("\\s+")}(?![\\p{L}\\p{N}])`,
    "gu",
  );
  return [...phrase.matchAll(motif)].map((m) => [m.index, m.index + m[0].length]);
}

function cellule(texte: string): Cellule | null {
  const trouves = nombresSitues(texte).filter((n) => !n.cle.startsWith("txt:") && !n.annee);
  const n = trouves[0];
  if (trouves.length !== 1 || n === undefined) return null;
  const negatif = /[-−–]\s*$/u.test(texte.slice(0, n.position));
  return { valeur: negatif ? -n.valeur : n.valeur, unite: n.cle.replace(/^[\d.]+/, "") };
}

/** Le dernier tableau de l'exemple, s'il a des lignes NOMMÉES et au moins deux colonnes. */
export function lireTableau(html: string): TableauLu | null {
  const table = html.match(/<table(?=[\s>])[\s\S]*?<\/table>/gi)?.at(-1);
  if (table === undefined) return null;
  const rangs = [...table.matchAll(/<tr(?=[\s>])[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) => ({
    entete: !/<td(?=[\s>])/i.test(m[1]!),
    cases: [...m[1]!.matchAll(/<(t[hd])(?=[\s>])[^>]*>([\s\S]*?)<\/\1>/gi)].map((c) =>
      texteDe(c[2]!),
    ),
  }));
  const colonnes = rangs.find((r) => r.entete)?.cases.slice(1) ?? [];
  const lignes = rangs
    .filter((r) => !r.entete && /^\p{L}/u.test(r.cases[0] ?? ""))
    .map((r) => ({ nom: r.cases[0]!, cellules: r.cases.slice(1).map(cellule) }));
  return colonnes.length >= 2 && lignes.length > 0 ? { colonnes, lignes } : null;
}

/** Une mention d'une ligne ou d'une colonne (`rang` dans le tableau), à sa place dans la phrase. */
interface Mention {
  readonly rang: number;
  readonly debut: number;
  readonly fin: number;
}

/**
 * Les lignes citées, par leur libellé entier ou par leur premier mot s'il n'est qu'à elles. Une
 * mention comprise dans une plus longue (« marge » dans « marge nette ») ne compte pas.
 */
function lignesCitees(phrase: string, t: TableauLu): Mention[] {
  const premiers = t.lignes.map((l) => motsDe(l.nom)[0]);
  const toutes = t.lignes.flatMap((l, rang) => {
    let trouvees = mentions(phrase, motsDe(l.nom));
    const tete = premiers[rang];
    if (
      trouvees.length === 0 &&
      tete !== undefined &&
      premiers.filter((p) => p === tete).length === 1
    )
      trouvees = mentions(phrase, [tete]);
    return trouvees.map(([debut, fin]) => ({ rang, debut, fin }));
  });
  return toutes.filter(
    (m) =>
      !toutes.some(
        (x) => x.debut <= m.debut && x.fin >= m.fin && x.fin - x.debut > m.fin - m.debut,
      ),
  );
}

/** La phrase sans les libellés de colonnes cités, d'au moins deux mots (« avec l'IA »). */
export function sansColonnesCitees(phrase: string, t: TableauLu): string {
  const texte = phrase.normalize("NFKC");
  const plie = plier(texte);
  const signes = texte.split("");
  for (const c of t.colonnes) {
    const mots = motsDe(c);
    if (mots.length < 2) continue;
    for (const [debut, fin] of mentions(plie, mots)) signes.fill(" ", debut, fin);
  }
  return signes.join("");
}

/** Ce qui change de colonne : la ponctuation forte, ou un mot qui oppose ou enchaîne. */
const SEPARATEUR = /[;:]|,\s|(?<!\p{L})(?:puis|contre|et|mais|tandis|alors)(?!\p{L})/gu;

/** Distance d'une mention au montant : chaque séparateur franchi pèse plus que tous les signes. */
function cout(phrase: string, debut: number, fin: number, c: Mention): number {
  const [a, b] = c.fin <= debut ? [c.fin, debut] : [fin, c.debut];
  const entre = phrase.slice(a, Math.max(a, b));
  return (entre.match(SEPARATEUR)?.length ?? 0) * 1000 + entre.length;
}

/** La colonne citée au plus près du montant, sans franchir de séparateur si une autre ne le fait pas. */
function colonneProche(
  phrase: string,
  debut: number,
  fin: number,
  citees: ReadonlyArray<Mention>,
): number | null {
  const c = (m: Mention) => cout(phrase, debut, fin, m);
  return [...citees].sort((x, y) => c(x) - c(y))[0]?.rang ?? null;
}

/**
 * La ligne citée au plus près du montant. Doute (`null`, le montant est refusé) : deux lignes à
 * égale distance, ou la plus proche suit le montant alors qu'une autre le précède sans séparateur.
 */
function ligneProche(
  phrase: string,
  debut: number,
  fin: number,
  citees: ReadonlyArray<Mention>,
): number | null {
  const c = (m: Mention) => cout(phrase, debut, fin, m);
  const [proche, ...autres] = [...citees].sort((x, y) => c(x) - c(y));
  if (proche === undefined) return null;
  const doute = autres.some(
    (x) =>
      x.rang !== proche.rang &&
      (c(x) === c(proche) || (proche.debut >= fin && x.fin <= debut && c(x) < 1000)),
  );
  return doute ? null : proche.rang;
}

/** La phrase parle d'un écart. */
const ECART =
  /(?<!\p{L})(?:ecarts?|difference|de plus|de moins|en plus|en moins|gains?|gagn\p{L}*|supplementaires?|augment\p{L}*|hausse|baiss\p{L}*|amelior\p{L}*|progress\p{L}*|recul\p{L}*|perd\p{L}*|de mieux|econom\p{L}*|rapport\p{L}*|ajout\p{L}*)(?!\p{L})/u;
/** Juste avant le montant : c'est un écart, jamais la valeur d'une cellule. */
const ECART_AVANT =
  /(?<!\p{L})(?:(?:ecart|gain|difference|hausse|baisse|recul|progression|perte)(?: (?:de |d )(?:la |le )?\p{L}+)?(?: (?:est de|de|atteint|monte a|s eleve a|passe a|vaut))?|(?:gagne|augmente|progresse|baisse|recule|perd|diminue|ajoute|rapporte|economise)(?:nt)?(?: de)?)\s*:?\s*$/u;
const ECART_APRES =
  /^\s*(?:€\s*)?(?:ht\s+)?(?:de plus|de moins|supplementaires?|de mieux|d ecart)/u;
const PERTE =
  /(?<!\p{L})(?:baiss\p{L}*|recul\p{L}*|perd\p{L}*|perte|diminu\p{L}*|de moins)(?!\p{L})/u;
const HAUSSE =
  /(?<!\p{L})(?:gain|gagn\p{L}*|hausse|augment\p{L}*|progress\p{L}*|de plus|supplementaires?|de mieux|ajout\p{L}*|rapport\p{L}*|econom\p{L}*)(?!\p{L})/u;

const pareil = (a: number, b: number) => Math.abs(a - b) < 0.005;

export function lirePhraseDansTableau(phrase: string, t: TableauLu): Lecture {
  const texte = phrase.normalize("NFKC");
  const plie = plier(texte);
  const nommees = lignesCitees(plie, t);
  const citees = t.colonnes.flatMap((c, rang) =>
    mentions(plie, motsDe(c)).map(([debut, fin]) => ({ rang, debut, fin })),
  );
  const ecartDit = ECART.test(plie);
  if (nommees.length === 0 && !ecartDit) return "autre";
  const strict = nommees.length > 0 && citees.length > 0;
  const unites = new Set(
    t.lignes.flatMap((l) => l.cellules.flatMap((c) => (c === null ? [] : [c.unite]))),
  );
  const nombres = nombresSitues(texte).filter((n) => n.notable && !n.annee);
  let lus = 0;
  let horsTableau = 0;
  for (const n of nombres) {
    const unite = n.cle.replace(/^[\d.]+/, "");
    // Un montant seul est tenu au tableau ; une quantité ou un pourcentage garde l'ancien contrôle.
    if (n.cle.startsWith("txt:") || !unites.has(unite) || !/€/.test(unite)) {
      horsTableau += 1;
      continue;
    }
    const fin = plie.indexOf("€", n.position) + 1;
    const avant = plie.slice(Math.max(0, n.position - 45), n.position);
    const apres = plie.slice(fin, fin + 24);
    const marqueAvant = ECART_AVANT.exec(avant)?.[0];
    const marqueApres = ECART_APRES.exec(apres)?.[0];
    const seulEcart = marqueAvant !== undefined || marqueApres !== undefined;
    // Valeur unitaire (« 40 dossiers à 6 € », « 6 € par dossier ») qu'aucune case ne porte : une
    // hypothèse ou un quotient, que l'appelant recalcule. Le tableau n'a rien à en dire.
    const unitaire =
      /^\s*(?:ht\s+)?(?:par\s|chacun)/u.test(apres) || /(?<!\p{L})\d+ \p{L}+ a $/u.test(avant);
    const dansUneCase = t.lignes.some((l) =>
      l.cellules.some((c) => c !== null && c.unite === unite && pareil(c.valeur, n.valeur)),
    );
    if (unitaire && !seulEcart && !dansUneCase) {
      horsTableau += 1;
      continue;
    }
    const sens = `${marqueAvant ?? ""} ${marqueApres ?? ""}`;
    const colonne = colonneProche(plie, n.position, fin, citees);
    const rang = ligneProche(plie, n.position, fin, nommees);
    // Sans ligne nommée (écart seul), toutes sont lues ; en cas de doute, aucune.
    const lignes = nommees.length === 0 ? t.lignes : t.lignes.filter((_, i) => i === rang);
    const admis = lignes.some((l) =>
      l.cellules.some((c, i) => {
        if (c === null || c.unite !== unite || (colonne !== null && i !== colonne)) return false;
        if (!seulEcart && pareil(c.valeur, n.valeur)) return true;
        if (!seulEcart && !ecartDit) return false;
        return l.cellules.some(
          (autre, j) =>
            j !== i &&
            autre !== null &&
            autre.unite === unite &&
            pareil(Math.abs(c.valeur - autre.valeur), n.valeur) &&
            // Sans colonne citée, le sens ne se vérifie pas : les deux cellules sont essayées.
            (colonne === null ||
              ((PERTE.test(sens) ? c.valeur < autre.valeur : true) &&
                (HAUSSE.test(sens) ? c.valeur > autre.valeur : true))),
        );
      }),
    );
    if (!admis) return "faux";
    lus += 1;
  }
  return strict && lus > 0 && horsTableau === 0 ? "juste" : "autre";
}
