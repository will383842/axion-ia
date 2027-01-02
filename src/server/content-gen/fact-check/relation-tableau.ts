/**
 * La phrase qui RELIE les nombres d'un exemple chiffré (module pur). Comme la phrase stricte, c'est
 * une liste de formes PERMISES, du premier au dernier signe, et chaque forme porte une égalité à
 * vérifier : un nombre juste pris seul ne prouve rien. Toute autre phrase est refusée ici.
 *  1. « L'écart [de LIGNE] de X vient de [CAUSE :] N unités à P chacun » : N × P = X ;
 *  2. « L'écart de X vient des N unités[, soit P par unité] » : les hypothèses donnent P par unité ;
 *  3. « L'écart de X représente P par unité » : N × P = X, au centime ;
 *  4. « Sur les T unités rendues, A viennent de LIGNE » : T et A sont les écarts du total et de la
 *     ligne, entre les deux mêmes colonnes, et A ≤ T ;
 *  5. « Il reste à vérifier les N unités[ avant de retenir les X de la colonne « COLONNE »] ».
 * X est l'écart de deux cases d'une même ligne, N une quantité écrite dans les hypothèses.
 * Les gardes (source, client, promesse, prix maison…) sont tenues par `blocs-exemple.ts`.
 */

import { lireTableauStrict, normaliserExemple, type TableauStrict } from "./phrase-stricte-tableau";

interface Quantite {
  readonly n: number;
  readonly unite: string;
}

const NB = String.raw`\d{1,3}(?:[ .]\d{3})+(?:,\d+)?|\d+(?:,\d+)?`;
/** Un mot compté, ou l'euro. */
const U = String.raw`€|\p{L}+`;
const PARTICIPE_IA = / (?:propos|prépar|rempl|sais|calcul|fai)(?:é|i|t)e?s? par l'ia$/u;

const lireNombre = (t: string): number => Number(t.replace(/[ .]/g, "").replace(",", "."));

/** L'unité au singulier : « h » et « heures » sont la même, « euros » et « € » aussi. */
const uniteDe = (mot: string): string => {
  if (/^(?:€|euros?)$/u.test(mot)) return "€";
  if (/^(?:h|heures?)$/u.test(mot)) return "heure";
  if (/^(?:mn|min|minutes?)$/u.test(mot)) return "minute";
  return mot.replace(/(?<=..)[sx]$/u, "");
};

const pareil = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;

/** Une case : un seul nombre et son unité, à défaut celle que nomme le libellé de la ligne. */
function lireCase(texte: string, ligne: string): Quantite | null {
  const m = new RegExp(`^([-−–+]?) ?(${NB})(?: ?(${U}))?$`, "u").exec(
    texte.replace(/ ht$/u, "").trim(),
  );
  if (m === null) return null;
  const delaLigne = ["heures?|h", "euros?|€", "minutes?|min"].filter((u) =>
    new RegExp(`(?<!\\p{L})(?:${u})(?!\\p{L})`, "u").test(ligne),
  );
  const unite = m[3] ?? (delaLigne.length === 1 ? delaLigne[0]!.split(/[?|]/)[0]! : null);
  if (unite === null) return null;
  const n = lireNombre(m[2]!);
  return { n: /[-−–]/.test(m[1]!) ? -n : n, unite: uniteDe(unite) };
}

interface LigneLue {
  readonly nom: string;
  readonly cases: ReadonlyArray<Quantite | null>;
}

interface Exemple {
  readonly tableau: TableauStrict;
  readonly lignes: ReadonlyArray<LigneLue>;
  readonly hypotheses: string;
  /** Tout l'exemple, hypothèses et tableau. */
  readonly texte: string;
}

/** Écart signé d'une ligne entre deux colonnes : la première moins la seconde. */
function ecart(l: LigneLue, i: number, j: number, unite: string): number | null {
  const a = l.cases[i];
  const b = l.cases[j];
  return a && b && a.unite === unite && b.unite === unite ? a.n - b.n : null;
}

const paires = (t: TableauStrict): Array<[number, number]> =>
  t.colonnes.flatMap((_, i) =>
    t.colonnes.flatMap((__, j): [number, number][] => (i < j ? [[i, j]] : [])),
  );

const motsDe = (t: string): string[] =>
  t
    .split(/[^\p{L}\p{N}]+/u)
    .filter((m) => m.length > 1 && !/^(?:de|du|des|la|le|les|au|aux|en|et|par|pour)$/u.test(m))
    .map((m) => uniteDe(m));

/** La SEULE ligne que ces mots nomment : libellé cité entre guillemets, ou mots tous écrits dedans. */
function ligneNommee(nom: string, lignes: ReadonlyArray<LigneLue>): LigneLue | null {
  const cite = /^ligne "([^"]+)"$/u.exec(nom)?.[1];
  const mots = motsDe(nom);
  const trouvees = lignes.filter((l) => {
    if (cite !== undefined) return l.nom === cite;
    const siens = new Set(motsDe(l.nom));
    return mots.length > 0 && mots.every((m) => siens.has(m));
  });
  return trouvees.length === 1 ? trouvees[0]! : null;
}

/** X est-il l'écart de deux cases d'une même ligne (de la ligne et de la colonne dites, s'il y en a) ? */
function estUnEcart(x: Quantite, e: Exemple, ligne?: string, colonne?: string): boolean {
  const nommee = ligne === undefined ? null : ligneNommee(ligne, e.lignes);
  if (ligne !== undefined && nommee === null) return false;
  const rang = colonne === undefined ? -1 : e.tableau.colonnes.indexOf(colonne);
  if (colonne !== undefined && rang < 0) return false;
  return (nommee === null ? e.lignes : [nommee]).some((l) =>
    paires(e.tableau)
      .filter(([i, j]) => rang < 0 || i === rang || j === rang)
      .some(([i, j]) => {
        const d = ecart(l, i, j, x.unite);
        return d !== null && d !== 0 && pareil(Math.abs(d), x.n);
      }),
  );
}

/** Les quantités de cette unité écrites dans les hypothèses (« 40 dossiers »), sans doublon. */
function quantites(unite: string, e: Exemple): number[] {
  const motif = new RegExp(`(?<![\\p{L}\\p{N},.])(${NB}) (\\p{L}+)`, "gu");
  const trouvees = [...e.hypotheses.matchAll(motif)]
    .filter((m) => uniteDe(m[2]!) === unite)
    .map((m) => lireNombre(m[1]!));
  return [...new Set(trouvees)];
}

/** Les hypothèses donnent-elles une valeur P « par unité » telle que N × P = X ? */
function valeurUnitaireDonnee(x: Quantite, n: number, unite: string, e: Exemple): boolean {
  const motif = new RegExp(
    `(?<![\\p{L}\\p{N},.])(${NB}) ?(${U})(?: [^\\d;.,]*)? (?:par|chaque|pour chaque) (\\p{L}+)`,
    "gu",
  );
  return [...e.hypotheses.matchAll(motif)].some(
    (m) =>
      uniteDe(m[2]!) === x.unite && uniteDe(m[3]!) === unite && pareil(lireNombre(m[1]!) * n, x.n),
  );
}

/** La cause dite avant le calcul : ses mots viennent tous de l'exemple, jamais un outil. */
function causeDeLExemple(cause: string, e: Exemple): boolean {
  const connus = new Set(motsDe(e.texte));
  const mots = motsDe(cause.replace(/^(?:nouvelle|nouveau|nouvel) /u, ""));
  return (
    mots.length > 0 &&
    mots.every((m) => connus.has(m)) &&
    !/(?<!\p{L})(?:ia|outil|logiciel|automatis\p{L}*|robot|solution)s?(?!\p{L})/u.test(cause)
  );
}

const ECART = new RegExp(
  String.raw`^(?:dans la colonne "(?<colonne>[^"]+)", )?l'écart (?:(?:de la |de l'|du |des |de )(?<ligne>(?:ligne "[^"]+"|\p{L}[^\d":,;]*?)) )?de (?<x>${NB}) ?(?<ux>${U}) (?<suite>.+)$`,
  "u",
);
const DE = String.raw`(?:de la |de l'|du |des |de |d')`;
const VIENT_DU_CALCUL = new RegExp(
  String.raw`^vient (?:${DE}(?<cause>\p{L}[^\d":,;]*?) : |des |de )(?<n>${NB}) (?<un>\p{L}+) à (?<p>${NB}) ?(?<up>${U})(?: chacune?)?$`,
  "u",
);
const VIENT_DES_UNITES = new RegExp(
  String.raw`^vient (?:des|de) (?<n>${NB}) (?<un>\p{L}+)(?:, soit (?<p>${NB}) ?(?<up>${U}) par (?<un2>\p{L}+))?$`,
  "u",
);
const REPRESENTE = new RegExp(
  String.raw`^(?:représente|correspond à|revient à) (?<p>${NB}) ?(?<up>${U}) par (?<un>\p{L}+)$`,
  "u",
);

function ecartExplique(phrase: string, e: Exemple): boolean {
  const m = ECART.exec(phrase)?.groups;
  if (m === undefined) return false;
  const x: Quantite = { n: lireNombre(m["x"]!), unite: uniteDe(m["ux"]!) };
  if (!estUnEcart(x, e, m["ligne"], m["colonne"])) return false;
  const suite = m["suite"]!;
  const calcul = VIENT_DU_CALCUL.exec(suite)?.groups;
  if (calcul !== undefined) {
    const n = lireNombre(calcul["n"]!);
    return (
      uniteDe(calcul["up"]!) === x.unite &&
      quantites(uniteDe(calcul["un"]!), e).includes(n) &&
      pareil(n * lireNombre(calcul["p"]!), x.n) &&
      (calcul["cause"] === undefined || causeDeLExemple(calcul["cause"], e))
    );
  }
  const unites = VIENT_DES_UNITES.exec(suite)?.groups;
  if (unites !== undefined) {
    const n = lireNombre(unites["n"]!);
    const unite = uniteDe(unites["un"]!);
    const soit = unites["p"];
    return (
      quantites(unite, e).includes(n) &&
      valeurUnitaireDonnee(x, n, unite, e) &&
      (soit === undefined ||
        (uniteDe(unites["up"]!) === x.unite &&
          uniteDe(unites["un2"]!) === unite &&
          pareil(n * lireNombre(soit), x.n)))
    );
  }
  const part = REPRESENTE.exec(suite)?.groups;
  if (part === undefined || uniteDe(part["up"]!) !== x.unite) return false;
  // Une seule quantité possible, sinon on ne sait pas par quoi l'écart est divisé.
  const [n, ...autres] = quantites(uniteDe(part["un"]!), e);
  return n !== undefined && autres.length === 0 && pareil(n * lireNombre(part["p"]!), x.n);
}

const SUR = new RegExp(
  String.raw`^sur les (?<t>${NB}) ?(?<ut>${U}) (?<sens>rendue?s|en moins|de moins|d'écart), (?<a>${NB})(?: ?(?<ua>€|heures?|h|minutes?|min))? (?:viennent|vient|proviennent|provient) ${DE}(?<ligne>ligne "[^"]+"|\p{L}[^\d":,;]*?)$`,
  "u",
);
const TOTAL = /(?<!\p{L})(?:total|totale|totaux|ensemble)(?!\p{L})/u;

function partDuTotal(phrase: string, e: Exemple): boolean {
  const m = SUR.exec(phrase)?.groups;
  if (m === undefined) return false;
  const t: Quantite = { n: lireNombre(m["t"]!), unite: uniteDe(m["ut"]!) };
  const a = lireNombre(m["a"]!);
  const ua = m["ua"];
  if ((ua === undefined ? t.unite === "€" : uniteDe(ua) !== t.unite) || a <= 0 || a > t.n) {
    return false;
  }
  const postes = e.lignes.filter((l) => !TOTAL.test(l.nom));
  // « proposé par l'IA » : admis si l'exemple parle de l'IA, la ligne seule porte le calcul.
  const dit = m["ligne"]!;
  const parIa = PARTICIPE_IA.test(dit) && /(?<!\p{L})ia(?!\p{L})/u.test(e.texte);
  const ligne =
    ligneNommee(dit, postes) ?? (parIa ? ligneNommee(dit.replace(PARTICIPE_IA, ""), postes) : null);
  if (ligne === null) return false;
  return paires(e.tableau).some(([i, j]) => {
    const part = ecart(ligne, i, j, t.unite);
    if (part === null) return false;
    const total = e.lignes
      .filter((l) => TOTAL.test(l.nom))
      .map((l) => ecart(l, i, j, t.unite))
      .filter((d) => d !== null);
    // Sans ligne de total : la somme des écarts des postes de cette unité.
    const somme = postes.reduce((s, l) => s + (ecart(l, i, j, t.unite) ?? 0), 0);
    const ecarts = total.length > 0 ? total : [somme];
    const signe = m["sens"] === "d'écart" ? Math.sign(part) : 1;
    return pareil(part * signe, a) && ecarts.length === 1 && pareil(ecarts[0]! * signe, t.n);
  });
}

const RESTE = new RegExp(
  String.raw`^il reste à (?:vérifier|contrôler|relire|revoir|trier|classer|relever|pointer|compter) les (?<n>${NB}) (?<un>\p{L}+)(?: avant de (?:retenir|garder|utiliser) les (?<x>${NB}) ?(?<ux>${U}) de la colonne "(?<colonne>[^"]+)")?$`,
  "u",
);

function resteAFaire(phrase: string, e: Exemple): boolean {
  const m = RESTE.exec(phrase)?.groups;
  if (m === undefined) return false;
  const unite = uniteDe(m["un"]!);
  if (unite === "euro" || unite === "€") return false;
  if (!quantites(unite, e).includes(lireNombre(m["n"]!))) return false;
  if (m["x"] === undefined) return true;
  const rang = e.tableau.colonnes.indexOf(m["colonne"]!);
  const x = lireNombre(m["x"]);
  return e.lignes.some((l) => {
    const c = l.cases[rang];
    return !!c && c.unite === uniteDe(m["ux"]!) && pareil(c.n, x);
  });
}

/** Le paragraphe est-il UNE phrase qui relie des nombres de l'exemple `html`, et la relation est-elle vraie ? */
export function estRelationVraie(paragraphe: string, html: string): boolean {
  const tableau = lireTableauStrict(html);
  if (tableau === null) return false;
  const e: Exemple = {
    tableau,
    lignes: tableau.lignes.map((l) => ({
      nom: l.nom,
      cases: l.cellules.map((c) => lireCase(c, l.nom)),
    })),
    hypotheses: normaliserExemple(html.slice(0, html.toLowerCase().lastIndexOf("<table"))),
    texte: normaliserExemple(html),
  };
  const phrase = normaliserExemple(paragraphe)
    .replace(/ ?\.$/, "")
    .replace(/^dans cet exemple, /, "")
    .replace(/ ht(?= |$)/gu, "");
  return ecartExplique(phrase, e) || partDuTotal(phrase, e) || resteAFaire(phrase, e);
}

/** Mots qui annoncent une cause ou un reste : hors des formes permises, la phrase est refusée. */
const MOT_DE_RELATION =
  /(?<![\p{L}])(?:vien(?:t|nent)|provien(?:t|nent)|s['’]expliquent?|restent? (?:à|encore))(?![\p{L}])/iu;
const PRODUIT = new RegExp(String.raw`(?<![\p{L}\p{N},.])(${NB}) (\p{L}+) à (${NB}) ?€`, "giu");

/**
 * La phrase relie-t-elle des nombres sans que la relation soit établie ? Une cause ou un reste dit
 * hors des formes permises ; ou « N unités à P € » dont le produit n'est aucun montant de la phrase
 * ni de l'exemple.
 */
export function relationNonEtablie(phrase: string, exemple: string): boolean {
  const lu = phrase.normalize("NFKC").replace(/\s+/g, " ");
  if (MOT_DE_RELATION.test(lu.replace(/«[^«»]*»/gu, "« »"))) return true;
  const montants = (t: string) =>
    [...t.matchAll(new RegExp(`(?<![\\p{L}\\p{N},.])(${NB}) ?€`, "gu"))].map((m) =>
      lireNombre(m[1]!),
    );
  return [...lu.matchAll(PRODUIT)].some((m) => {
    const produit = lireNombre(m[1]!) * lireNombre(m[3]!);
    const reste = lu.replace(m[0], " ");
    const dits = montants(reste);
    return !(dits.length > 0 ? dits : montants(exemple)).some((v) => pareil(v, produit));
  });
}
