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

interface Libelle {
  readonly mots: ReadonlyArray<string>;
  /** Ce que le libellé écrit lui-même entre le mot `i` et le suivant. */
  readonly entre: ReadonlyArray<string>;
}

const libelleDe = (libelle: string): Libelle => ({
  mots: motsDe(libelle),
  entre: plier(libelle)
    .split(/[\p{L}\p{N}]+/u)
    .slice(1, -1),
});

const echappe = (signes: string) => signes.replace(/[\\\]^-]/g, "\\$&");

/**
 * Positions où le libellé est écrit, mots entiers et dans l'ordre. Entre deux mots : des blancs, ou
 * la ponctuation que le libellé écrit lui-même à cet endroit ; jamais un autre mot.
 */
function mentions(phrase: string, { mots, entre }: Libelle): Array<[number, number]> {
  if (mots.length === 0) return [];
  const source = mots
    .map((m, i) => {
      if (i === 0) return `${m}[sx]?`;
      const signes = [...new Set((entre[i - 1] ?? "").replace(/\s/g, ""))].join("");
      const saut = signes === "" ? "\\s+" : `[\\s${echappe(signes)}]+`;
      return `${saut}${m}[sx]?`;
    })
    .join("");
  const motif = new RegExp(`(?<![\\p{L}\\p{N}])${source}(?![\\p{L}\\p{N}])`, "gu");
  return [...phrase.matchAll(motif)].map((m) => [m.index, m.index + m[0].length]);
}

const PARENTHESE_FINALE = /\s*\([^()]*\)\s*$/u;

const contient = (long: ReadonlyArray<string>, court: ReadonlyArray<string>): boolean =>
  long.some((_, i) => court.every((m, j) => long[i + j] === m));

/** Le libellé sans sa parenthèse finale, s'il n'est qu'à lui ; `null` sinon. */
function raccourci(noms: ReadonlyArray<string>, rang: number): Libelle | null {
  const nom = noms[rang]!;
  if (!PARENTHESE_FINALE.test(nom)) return null;
  const court = libelleDe(nom.replace(PARENTHESE_FINALE, ""));
  const partage = noms.some((autre, i) => i !== rang && contient(motsDe(autre), court.mots));
  return court.mots.length === 0 || partage ? null : court;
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
  /** Début de la parenthèse finale, quand le libellé est cité avec elle. */
  readonly parenthese?: number;
}

/** Les mentions d'un libellé, entier ou sans sa parenthèse finale. */
function mentionsDuLibelle(phrase: string, noms: ReadonlyArray<string>, rang: number): Mention[] {
  const entieres = mentions(phrase, libelleDe(noms[rang]!));
  const court = raccourci(noms, rang);
  const courtes = court === null ? [] : mentions(phrase, court);
  return [
    ...entieres.map(([debut, fin]) => {
      const parenthese = courtes.find((c) => c[0] === debut)?.[1];
      return { rang, debut, fin, ...(parenthese === undefined ? {} : { parenthese }) };
    }),
    ...courtes
      .filter(([debut]) => !entieres.some((e) => e[0] === debut))
      .map(([debut, fin]) => ({ rang, debut, fin })),
  ];
}

const plusLongue = (m: Mention, autres: ReadonlyArray<Mention>): boolean =>
  autres.some((x) => x.debut <= m.debut && x.fin >= m.fin && x.fin - x.debut > m.fin - m.debut);

/**
 * Les lignes citées, par leur libellé (entier ou sans sa parenthèse finale) ou par leur premier mot
 * s'il n'est qu'à elles. Une mention comprise dans une plus longue (« marge » dans « marge nette »)
 * ne compte pas.
 */
function lignesCitees(phrase: string, t: TableauLu): Mention[] {
  const noms = t.lignes.map((l) => l.nom);
  const premiers = noms.map((n) => motsDe(n)[0]);
  const toutes = noms.flatMap((_, rang) => {
    const trouvees = mentionsDuLibelle(phrase, noms, rang);
    const tete = premiers[rang];
    if (
      trouvees.length === 0 &&
      tete !== undefined &&
      premiers.filter((p) => p === tete).length === 1
    )
      return mentions(phrase, { mots: [tete], entre: [] }).map(([debut, fin]) => ({
        rang,
        debut,
        fin,
      }));
    return trouvees;
  });
  return toutes.filter((m) => !plusLongue(m, toutes));
}

/** Les colonnes citées. « Années suivantes » écrit dans le libellé d'une ligne n'en est pas une. */
function colonnesCitees(phrase: string, t: TableauLu, lignes: ReadonlyArray<Mention>): Mention[] {
  return t.colonnes
    .flatMap((_, rang) => mentionsDuLibelle(phrase, t.colonnes, rang))
    .filter((m) => !plusLongue(m, lignes));
}

/** `signes` où chaque mention est remplacée par `par`, à longueur égale. */
function masquer(texte: string, cites: ReadonlyArray<Mention>, par: string): string {
  const signes = texte.split("");
  for (const { debut, fin } of cites) signes.fill(par, debut, fin);
  return signes.join("");
}

/**
 * La phrase où les libellés réellement cités (entiers ou sans leur parenthèse finale) sont remplacés
 * par des « x » : leurs majuscules ne sont pas des noms propres.
 */
export function masquerLibellesCites(phrase: string, t: TableauLu): string {
  const texte = phrase.normalize("NFKC");
  const plie = plier(texte);
  const cites = [t.lignes.map((l) => l.nom), t.colonnes].flatMap((noms) =>
    noms.flatMap((_, rang) => mentionsDuLibelle(plie, noms, rang)),
  );
  return masquer(texte, cites, "x");
}

/** La parenthèse d'un libellé est un calcul : elle porte un signe d'opération. */
const CALCUL = /\([^()]*[−×+/][^()]*\)\s*$/u;

/**
 * La phrase sans la parenthèse des libellés de ligne recopiés en entier, quand c'est une formule :
 * un signe de calcul, et la phrase l'écrit entre ses parenthèses. Sinon ses mots sont un propos.
 */
export function sansParenthesesCitees(phrase: string, t: TableauLu): string {
  const texte = phrase.normalize("NFKC");
  const cites = lignesCitees(plier(texte), t).flatMap((m) =>
    m.parenthese !== undefined &&
    CALCUL.test(t.lignes[m.rang]!.nom.normalize("NFKC")) &&
    /^\s*\(/u.test(texte.slice(m.parenthese)) &&
    /^[^()\p{L}\p{N}]*\)/u.test(texte.slice(m.fin))
      ? [{ ...m, debut: m.parenthese }]
      : [],
  );
  return masquer(texte, cites, " ");
}

/** La phrase sans les libellés de colonnes cités, d'au moins deux mots (« avec l'IA »). */
export function sansColonnesCitees(phrase: string, t: TableauLu): string {
  const texte = phrase.normalize("NFKC");
  const plie = plier(texte);
  // Un seul mot (« Automatisation (option) » cité sans sa parenthèse) reste jugé comme un propos.
  const cites = t.colonnes
    .flatMap((_, rang) => mentionsDuLibelle(plie, t.colonnes, rang))
    .filter((m) => motsDe(plie.slice(m.debut, m.fin)).length >= 2);
  return masquer(texte, cites, " ");
}

/** Ce qui change de colonne : la ponctuation forte, ou un mot qui oppose ou enchaîne. */
const SEPARATEUR = /[;:]|,\s|(?<!\p{L})(?:puis|contre|et|mais|tandis|alors)(?!\p{L})/gu;

/** Distance d'une mention au montant : chaque séparateur franchi pèse plus que tous les signes. */
function cout(phrase: string, debut: number, fin: number, c: Mention): number {
  const [a, b] = c.fin <= debut ? [c.fin, debut] : [fin, c.debut];
  const entre = phrase.slice(a, Math.max(a, b));
  return (entre.match(SEPARATEUR)?.length ?? 0) * 1000 + entre.length;
}

/** Ce qui peut seul séparer un montant de SA colonne écrite après lui (« € dans la colonne « »). */
const COLLEE =
  /^\s*(?:€\s*)?(?:(?:ht|ttc|par an|par mois)\s+)?(?:(?:dans|sous) la colonne\s*|\(\s*(?:colonne\s*)?|(?:pour |en )?(?:la |les )?)?[«"“\s]*$/u;

/** Ce qui rattache un montant écrit après une colonne à autre chose qu'elle. */
const AUTRE_PROPOS =
  /[(—–]|(?<!\p{L})(?:contre|qui|que|qu|quand|lorsque|quoique|comme|face|lieu|rapport|non|pas|plutot|compar\p{L}*)(?!\p{L})/u;
/** Coupure nette entre un montant et la colonne qui ouvre la proposition suivante. */
const COUPURE = /[;:]|(?<!\p{L})(?:et|puis|mais|contre|tandis|alors)(?!\p{L})/u;

interface Montant {
  readonly debut: number;
  readonly fin: number;
}

/**
 * Autant de montants que de colonnes : la phrase ENTIÈRE est lue en les appariant dans l'ordre.
 * `null` (doute, la phrase est refusée) si un montant touche une autre colonne que la sienne, si
 * une colonne placée avant son montant en est séparée par un autre propos, ou si elle suit un
 * montant sans coupure nette.
 */
function apparier(
  phrase: string,
  montants: ReadonlyArray<Montant>,
  citees: ReadonlyArray<Mention>,
): number[] | null {
  const colonnes = [...citees].sort((a, b) => a.debut - b.debut);
  const avant = (k: number) => colonnes[k]!.fin <= montants[k]!.debut;
  const sur = montants.every((m, k) => {
    const c = colonnes[k]!;
    const collee = citees.find(
      (x) => x.debut >= m.fin && COLLEE.test(phrase.slice(m.fin, x.debut)),
    );
    if (collee !== undefined && collee.rang !== c.rang) return false;
    if (!avant(k)) return c.debut >= m.fin && !AUTRE_PROPOS.test(phrase.slice(m.fin, c.debut));
    if (AUTRE_PROPOS.test(phrase.slice(c.fin, m.debut))) return false;
    return k === 0 || !avant(k - 1) || COUPURE.test(phrase.slice(montants[k - 1]!.fin, c.debut));
  });
  return sur ? colonnes.map((c) => c.rang) : null;
}

/**
 * La colonne d'un montant : celle écrite collée après lui ; sinon la plus proche. Une colonne placée
 * après un séparateur ET suivie d'un autre montant ouvre la proposition suivante : elle passe après.
 */
function colonneProche(
  phrase: string,
  debut: number,
  fin: number,
  citees: ReadonlyArray<Mention>,
): number | null {
  const collee = citees.find((m) => m.debut >= fin && COLLEE.test(phrase.slice(fin, m.debut)));
  if (collee !== undefined) return collee.rang;
  const c = (m: Mention) => {
    const brut = cout(phrase, debut, fin, m);
    const suivante = m.debut >= fin && brut >= 1000 && /\d/.test(phrase.slice(m.fin));
    return suivante ? brut + 1_000_000 : brut;
  };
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
  /(?<!\p{L})(?:(?:ecart|gain|difference|hausse|baisse|recul|progression|perte)(?: (?:de |d )(?:la |le )?(?:\p{L}+|_+))?(?: (?:est de|de|atteint|monte a|s eleve a|passe a|vaut))?|(?:gagne|augmente|progresse|baisse|recule|perd|diminue|ajoute|rapporte|economise)(?:nt)?(?: de)?)\s*:?\s*$/u;
const ECART_APRES =
  /^\s*(?:€\s*)?(?:ht\s+)?(?:de plus|de moins|supplementaires?|de mieux|d ecart)/u;
const PERTE =
  /(?<!\p{L})(?:baiss\p{L}*|recul\p{L}*|perd\p{L}*|perte|diminu\p{L}*|de moins)(?!\p{L})/u;
const HAUSSE =
  /(?<!\p{L})(?:gain|gagn\p{L}*|hausse|augment\p{L}*|progress\p{L}*|de plus|supplementaires?|de mieux|ajout\p{L}*|rapport\p{L}*|econom\p{L}*)(?!\p{L})/u;

/*
 * Précisions qu'un libellé peut porter entre parenthèses (période, taxe, impôt, brut ou net, année).
 * L'ordre compte : chaque motif retire ce qu'il a reconnu avant le suivant.
 */
const PRECISIONS: ReadonlyArray<readonly [string, RegExp]> = [
  ["annee1", /(?<!\p{L})(?:premiere annee|1ere annee|1re annee|annee 1|an 1)(?![\p{L}\p{N}])/gu],
  ["annees-suivantes", /(?<!\p{L})annees? suivantes?(?!\p{L})/gu],
  ["annee2", /(?<!\p{L})(?:(?:deuxieme|seconde|2e|2eme) annee|(?:annee|an) 2)(?![\p{L}\p{N}])/gu],
  [
    "autre-annee",
    /(?<!\p{L})(?:(?:troisieme|quatrieme|cinquieme|derniere|prochaine|\d+e|\d+eme) annee|(?:annee|an) [3-9])(?![\p{L}\p{N}])/gu,
  ],
  ["heure", /(?<!\p{L})(?:(?:par|de l|a l|chaque) heure|horaires?)(?!\p{L})/gu],
  ["quinzaine", /(?<!\p{L})(?:quinzaines?)(?!\p{L})/gu],
  ["jour", /(?<!\p{L})(?:jours?|journees?|quotidien\p{L}*|journali\p{L}*)(?!\p{L})/gu],
  ["semaine", /(?<!\p{L})(?:semaines?|hebdo\p{L}*)(?!\p{L})/gu],
  ["mois", /(?<!\p{L})(?:mois|mensu\p{L}*|bimensu\p{L}*)(?!\p{L})/gu],
  ["trimestre", /(?<!\p{L})(?:trimestr\p{L}*)(?!\p{L})/gu],
  ["semestre", /(?<!\p{L})(?:semestr\p{L}*)(?!\p{L})/gu],
  ["an", /(?<!\p{L})(?:ans?|annees?|annu\p{L}*)(?!\p{L})/gu],
  ["ttc", /(?<!\p{L})(?:t\.?t\.?c|toutes taxes comprises)(?!\p{L})/gu],
  ["ht", /(?<!\p{L})(?:h\.?t|hors taxes?)(?!\p{L})/gu],
  ["taxe", /(?<!\p{L})taxes?(?!\p{L})/gu],
  ["avant-impot", /(?<!\p{L})avant (?:tout )?impots?(?!\p{L})/gu],
  ["apres-impot", /(?<!\p{L})apres (?:l )?impots?(?!\p{L})/gu],
  ["avant-charges", /(?<!\p{L})avant (?:toutes? )?(?:les )?charges?(?!\p{L})/gu],
  ["apres-charges", /(?<!\p{L})apres (?:toutes? )?(?:les )?charges?(?!\p{L})/gu],
  ["impot", /(?<!\p{L})(?:impots?|fiscal\p{L}*)(?!\p{L})/gu],
  ["charges", /(?<!\p{L})(?:charges?|cotisations?)(?!\p{L})/gu],
  ["brut", /(?<!\p{L})brute?s?(?!\p{L})/gu],
  ["net", /(?<!\p{L})(?:nets?|nettes?)(?!\p{L})/gu],
];

/** Les précisions écrites dans un texte plié. */
function precisionsDe(plie: string): Set<string> {
  let reste = plie;
  const trouvees = new Set<string>();
  for (const [cle, motif] of PRECISIONS)
    reste = reste.replace(motif, () => {
      trouvees.add(cle);
      return "_";
    });
  return trouvees;
}

/**
 * Une précision écrite hors des libellés n'est admise que si TOUTES les lignes citées la portent,
 * ou toutes les colonnes citées.
 */
function precisionContraire(
  hors: string,
  t: TableauLu,
  lignes: ReadonlyArray<Mention>,
  colonnes: ReadonlyArray<Mention>,
): boolean {
  const deTous = (noms: ReadonlyArray<string>) => {
    const ensembles = noms.map((n) => precisionsDe(plier(n.normalize("NFKC"))));
    return (p: string) => ensembles.length > 0 && ensembles.every((e) => e.has(p));
  };
  const parLignes = deTous(lignes.map((m) => t.lignes[m.rang]!.nom));
  const parColonnes = deTous(colonnes.map((m) => t.colonnes[m.rang]!));
  return [...precisionsDe(hors)].some((p) => !parLignes(p) && !parColonnes(p));
}

const MOT_VIDE =
  /^(?:a|de|des|du|la|le|les|un|une|et|ou|en|au|aux|par|sur|avec|sans|pour|dans|son|sa|ses|ce|cet|cette|qui|que|est|ligne|colonne|exemple|\d+)$/u;

/** Un mot propre au libellé d'une ligne non citée, écrit hors des libellés cités. */
function autreLigneEvoquee(
  hors: string,
  t: TableauLu,
  lignes: ReadonlyArray<Mention>,
  colonnes: ReadonlyArray<Mention>,
): boolean {
  const cites = new Set(lignes.map((m) => m.rang));
  const connus = new Set([
    ...[...cites].flatMap((r) => motsDe(t.lignes[r]!.nom)),
    ...colonnes.flatMap((m) => motsDe(t.colonnes[m.rang]!)),
  ]);
  const propres = new Set(
    t.lignes
      .flatMap((l, r) => (cites.has(r) ? [] : motsDe(l.nom)))
      .filter((m) => !connus.has(m) && !MOT_VIDE.test(m)),
  );
  return motsDe(hors).some((m) => propres.has(m));
}

/** Comparaison ou ressemblance que le tableau ne dit pas : la phrase reste refusée. */
const COMPARAISON =
  /(?<!\p{L})(?:(?:moins|plus|mieux|davantage|autant|aussi(?: \p{L}+)?|meme(?: \p{L}+)?) qu(?:e(?!\p{L})| )|(?:autant|davantage|egalement|comme|inferieure?s?|superieure?s?|identiques?|inchangee?s?|egale?s?|egalent|moitie|pareil\p{L}*|equivalent\p{L}*|doubl\p{L}*|tripl\p{L}*)(?!\p{L}))/u;

const pareil = (a: number, b: number) => Math.abs(a - b) < 0.005;

export function lirePhraseDansTableau(phrase: string, t: TableauLu): Lecture {
  const texte = phrase.normalize("NFKC");
  const plie = plier(texte);
  const nommees = lignesCitees(plie, t);
  const citees = colonnesCitees(plie, t, nommees);
  // Les mots et la ponctuation D'UN LIBELLÉ cité ne séparent rien et ne disent aucun écart.
  const hors = masquer(plie, [...nommees, ...citees], "_");
  const ecartDit = ECART.test(hors);
  if (nommees.length === 0 && !ecartDit) return "autre";
  if (precisionContraire(hors, t, nommees, citees)) return "faux";
  if (nommees.length > 0 && (autreLigneEvoquee(hors, t, nommees, citees) || COMPARAISON.test(hors)))
    return "faux";
  const strict = nommees.length > 0 && citees.length > 0;
  const unites = new Set(
    t.lignes.flatMap((l) => l.cellules.flatMap((c) => (c === null ? [] : [c.unite]))),
  );
  const nombres = nombresSitues(texte).filter((n) => n.notable && !n.annee);
  let horsTableau = 0;
  const montants = nombres.flatMap((n) => {
    // Un montant seul est tenu au tableau ; une quantité ou un pourcentage garde l'ancien contrôle.
    // Un montant écrit DANS la parenthèse d'un libellé recopié n'est pas un résultat.
    if (
      nommees.some(
        (m) => m.parenthese !== undefined && n.position >= m.parenthese && n.position < m.fin,
      )
    )
      return [];
    const unite = n.cle.replace(/^[\d.]+/, "");
    if (n.cle.startsWith("txt:") || !unites.has(unite) || !/€/.test(unite)) {
      horsTableau += 1;
      return [];
    }
    const fin = plie.indexOf("€", n.position) + 1;
    const avant = hors.slice(Math.max(0, n.position - 45), n.position);
    const apres = hors.slice(fin, fin + 24);
    const marqueAvant = ECART_AVANT.exec(avant)?.[0];
    const marqueApres = ECART_APRES.exec(apres)?.[0];
    return [
      {
        n,
        unite,
        debut: n.position,
        fin,
        seulEcart: marqueAvant !== undefined || marqueApres !== undefined,
        sens: `${marqueAvant ?? ""} ${marqueApres ?? ""}`,
      },
    ];
  });
  // Les montants qui sont des valeurs (pas des écarts) se répartissent entre les colonnes citées :
  // une chacun, ou une seule colonne pour des lignes nommées une par montant.
  const valeurs = montants.filter((m) => !m.seulEcart);
  let appariees: number[] | null = null;
  if (citees.length > 0 && valeurs.length > 0) {
    if (valeurs.length === citees.length) {
      if (valeurs.length > 1) {
        appariees = apparier(hors, valeurs, citees);
        if (appariees === null) return "faux";
      }
    } else if (
      citees.length !== 1 ||
      nommees.length !== valeurs.length ||
      new Set(nommees.map((m) => m.rang)).size !== valeurs.length
    )
      return "faux";
  }
  let lus = 0;
  const servies = new Set<number>();
  for (const montant of montants) {
    const { n, unite, fin, seulEcart, sens } = montant;
    const colonne =
      appariees?.[valeurs.indexOf(montant)] ?? colonneProche(hors, n.position, fin, citees);
    // « −10 800 € » n'est pas « 10 800 € » : le signe collé au montant est lu.
    const ecrit = /(?<![\p{L}\p{N}])(?:[-−]|− )$/u.test(texte.slice(0, n.position))
      ? -n.valeur
      : n.valeur;
    const rang = ligneProche(hors, n.position, fin, nommees);
    if (rang !== null) servies.add(rang);
    // Sans ligne nommée (écart seul), toutes sont lues ; en cas de doute, aucune.
    const lignes = nommees.length === 0 ? t.lignes : t.lignes.filter((_, i) => i === rang);
    const admis = lignes.some((l) =>
      l.cellules.some((c, i) => {
        if (c === null || c.unite !== unite || (colonne !== null && i !== colonne)) return false;
        if (!seulEcart && pareil(c.valeur, ecrit)) return true;
        if (ecrit < 0 || (!seulEcart && !ecartDit)) return false;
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
  // Un mot seul (« marge », « solde ») qui ne porte aucun montant évoque une autre ligne sans la lire.
  const motSeul = (m: Mention) => motsDe(plie.slice(m.debut, m.fin)).length === 1;
  if (montants.length > 0 && nommees.some((m) => !servies.has(m.rang) && motSeul(m))) return "faux";
  return strict && lus > 0 && horsTableau === 0 ? "juste" : "autre";
}
