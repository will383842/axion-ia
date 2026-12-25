/**
 * Un MÊME nombre écrit autrement : « 60 jours » et « soixante jours », « 12 % » et « 12 pour cent »,
 * « 1 200 € » et « 1200 euros ». Module pur, employé par le collecteur et le vérificateur en DERNIER
 * recours, quand la comparaison littérale a échoué. Deux mesures ne sont égales que si la valeur ET l'unité le sont ; un
 * nombre sans unité reconnue n'est jamais rapproché (échec fermé).
 */

import { nombresSitues, type NombreTrouve } from "./nombres";
import { debutDePhrase, resteDePhrase, texteVisible } from "./comparaison-souple";

interface Mesure {
  readonly debut: number;
  readonly fin: number;
  readonly valeur: number;
  /** « % », « € », « sur » (dénominateur de « 8 sur 10 ») ou un nom au singulier ; « » = inconnue. */
  readonly unite: string;
  /** Écrit avec un séparateur de milliers : jamais une année. */
  readonly milliers: boolean;
}

const VALEURS: Readonly<Record<string, number>> = {
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  onze: 11,
  douze: 12,
  treize: 13,
  quatorze: 14,
  quinze: 15,
  seize: 16,
  vingt: 20,
  trente: 30,
  quarante: 40,
  cinquante: 50,
  soixante: 60,
};
const MOTS = `${Object.keys(VALEURS)
  .filter((m) => m !== "un" && m !== "une")
  .join("|")}|vingts|cents?|mille`;
const NOMBRE_EN_LETTRES = `(?:${MOTS})(?:(?:-| )(?:${MOTS})|(?:-| )et(?:-| )(?:une?|onze))*`;
const UNITES =
  "jours?|mois|ans?|années?|semaines?|heures?|minutes?|fois|points?|salariés?|personnes?|collaborateurs?|employés?|clients?|entreprises?|pme|tpe|sociétés?|commerces?|commerçants?|établissements?|dirigeants?|fournisseurs?|commandes?|articles?";
const RE_MESURE = new RegExp(
  `(?<![\\p{L}\\d]|\\d[.,])(?:(\\d{1,3}(?:[ .]\\d{3})+|\\d+)(?:[.,](\\d{1,2}))?(?![.,]?\\d)|(${NOMBRE_EN_LETTRES})(?![\\p{L}-]))` +
    `(?! et demie?)(?: ?(milliers?|millions?|milliards?)(?!\\p{L}))?(?: ?(?:d'|de )?(?:(%|pour cents?|pourcents?)|(k€|m€|md€)|(€|euros?)|(${UNITES}))(?!\\p{L}))?(?! et demie?)`,
  "gu",
);

/** Valeur d'un nombre écrit en lettres ; `null` si la suite de mots n'est pas UN nombre (« dix vingt »). */
function valeurEnLettres(mots: string): number | null {
  let total = 0;
  let courant = 0;
  for (const mot of mots.split(/[- ]/)) {
    if (mot === "et") continue;
    if (/^cents?$/.test(mot)) {
      if (courant > 9) return null;
      courant = Math.max(1, courant) * 100;
      continue;
    }
    if (mot === "mille") {
      if (total > 0) return null;
      total = Math.max(1, courant) * 1000;
      courant = 0;
      continue;
    }
    const v = mot === "vingts" ? 20 : (VALEURS[mot] ?? 0);
    const reste = courant % 100;
    if (v === 20 && reste === 4) courant += 76;
    else if (reste === 0) courant += v;
    else if (reste >= 20 && reste % 10 === 0 && v < (reste === 60 || reste === 80 ? 20 : 10))
      courant += v;
    else if (reste % 20 === 10 && reste !== 30 && reste !== 50 && v >= 7 && v < 10) courant += v;
    else return null;
  }
  return total + courant;
}

const echelle = (mot: string | undefined): number =>
  mot === undefined ? 1 : /^millia/.test(mot) ? 1e9 : /^millio/.test(mot) ? 1e6 : 1e3;

/** `texte` doit déjà être en minuscules, espaces insécables ramenées à des espaces. */
function mesuresDe(texte: string): Mesure[] {
  const sortie: Mesure[] = [];
  for (const m of texte.matchAll(RE_MESURE)) {
    const [tout, entier, decimales, lettres, multiple, pourcent, abrege, euro, nom] = m;
    const base =
      entier !== undefined
        ? Number(`${entier.replace(/[ .]/g, "")}.${decimales ?? "0"}`)
        : valeurEnLettres(lettres ?? "");
    if (base === null) continue;
    const facteur =
      echelle(multiple) *
      (abrege === "k€" ? 1e3 : abrege === "m€" ? 1e6 : abrege === "md€" ? 1e9 : 1);
    const unite = pourcent
      ? "%"
      : abrege || euro
        ? "€"
        : nom
          ? nom.replace(/^années?$/, "an").replace(/s$/, "")
          : /(?<!\p{L})sur $/u.test(texte.slice(Math.max(0, m.index - 5), m.index))
            ? "sur"
            : "";
    sortie.push({
      debut: m.index,
      fin: m.index + tout.length,
      valeur: Math.round(base * facteur * 100) / 100,
      unite,
      milliers: entier !== undefined && /[ .]/.test(entier),
    });
  }
  return sortie;
}

const memeMesure = (a: Mesure, b: Mesure): boolean =>
  a.unite !== "" && a.unite === b.unite && a.valeur === b.valeur;

/** Même normalisation que `nombresSitues` : les positions des deux lectures se correspondent. */
const enPlace = (texte: string): string =>
  texte.normalize("NFKC").replace(/\s/g, " ").toLowerCase();

// ── Années ──────────────────────────────────────────────────────────────────────────────────────

const sansAccents = (t: string): string => t.normalize("NFD").replace(/\p{M}/gu, "");
/** Mots qui datent : suivis d'un nombre, même avec « de », ils annoncent une année. */
const DOCUMENT_OU_PERIODE =
  "n°|articles?|rapports?|enquetes?|barometres?|etudes?|sondages?|observatoires?|panoramas?|recensements?|lois?|decrets?|ordonnances?|reglements?|directives?|editions?|versions?|guides?|bilans?|exercices?|annees?|ans?|mois|trimestres?|semestres?|rentree|saisons?|ete|hiver|automne|printemps|noel|fin|debut|mi|depuis|des|en|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|donnees|statistiques|chiffres|comptes|resultats?|plans?|programmes?";
/** Mots qui ne datent que collés au nombre : « budget 2017 € », mais « budget de 2017 € ». */
const MONTANT_DATE =
  "budgets?|prix|tarifs?|baremes?|salaires?|smic|affaires|ca|couts?|depenses|montants?|ventes?|marches?";
const CONTEXTE_ANNEE = new RegExp(
  `(?<!\\p{L})(?:(?:${DOCUMENT_OU_PERIODE})(?:[ ,:(-]+(?:de|du|d'|l'|des|la|le|en|annee))*|(?:${MONTANT_DATE}))[ ,:(-]*$|\\d{4} ?(?:a|et|ou|-|/) ?$`,
  "u",
);
/** « 2017 % » n'est presque jamais une quantité : il faut un verbe qui la porte juste avant. */
const PORTE_UN_TAUX =
  /(?<!\p{L})(?:est|sont|etait|etaient|soit|atteint|atteignent|depasse|depassent|progresse|augmente|bondit?)(?: (?:de|a))? $/u;

/**
 * Vrai si le nombre en `position` est une quantité, pas une année : écrit avec un séparateur de milliers,
 * ou suivi aussitôt d'un montant ou d'un pourcentage que rien ne désigne comme daté. Dans le doute : année.
 */
function estQuantite(brut: string, position: number): boolean {
  const texte = enPlace(brut);
  if (mesuresDe(texte).find((x) => x.debut === position)?.milliers) return true;
  const unite =
    /^\d{4} ?(?:(%|pour ?cents?)|k€|m€|md€|€|euros?|millions?|milliards?)(?!\p{L})/u.exec(
      texte.slice(position),
    );
  if (!unite) return false;
  const avant = sansAccents(texte.slice(Math.max(0, position - 60), position));
  if (unite[1] !== undefined) return PORTE_UN_TAUX.test(avant);
  // « Insee 2017 € » : un nom propre collé au nombre le date.
  const collee = brut.normalize("NFKC").slice(0, position);
  return !CONTEXTE_ANNEE.test(avant) && !/\p{Lu}[\p{L}\d.'-]*\s$/u.test(collee);
}

/** Années citées par un texte, quantités exclues (« 2017 % » et « 2017 € » relus : souvent une année). */
export function anneesCitees(texte: string): number[] {
  return nombresSitues(texte)
    .filter(
      (n) =>
        (n.annee || (/^\d{4}\D/.test(n.cle) && !n.cle.includes("."))) &&
        n.valeur >= 1900 &&
        n.valeur <= 2100 &&
        !estQuantite(texte, n.position),
    )
    .map((n) => n.valeur);
}

// ── Mots et signes qui changent le sens d'un nombre ─────────────────────────────────────────────

/** Comparateur, approximation, négation, restriction, base ou période (sans accents, français et anglais). */
const QUALIFICATIF = new RegExp(
  `^(?:${[
    "plus|moins|davantage|min|max|mini|maxi|minim\\w*|maxim\\w*|jusqu|environ|env|presque|quasi\\w*|pres|proches?|autour|approx\\w*|ordre|peu",
    "virgule|fin|depass\\w*|exced\\w*|superieur\\w*|inferieur\\w*|dela|deca|dessus|dessous|plafon\\w*|plancher|entre|partir|limit\\w*",
    "seul\\w*|peine|voire|frol\\w*|approch\\w*|avoisin\\w*|avant|sans|hors|sauf|except\\w*",
    "n|ne|pas|non|aucun\\w*|jamais|ni|nul\\w*|guere|rien|faux|fausse",
    "ht|ttc|brut\\w*|nets?|nettes?|centimes?|chaque|mensuel\\w*|annuel\\w*|trimestriel\\w*|semestriel\\w*|hebdomadaire\\w*|quotidien\\w*|journali\\w*|horaires?",
    "ouvres?|ouvrables?|francs?|calendaires?|moitie|doubl\\w*|tripl\\w*|tiers|quarts?|demie?s?",
    "not|no|less|more|than|up|under|over|about|around|nearly|almost|least|most|per|each|every|below|above|between|only|monthly|yearly|annual\\w*",
  ].join("|")})$`,
);
const HAUSSE =
  /^(?:hauss|augment|progress|croi|accroi|gagn|grimp|bondi|monte(?:nt)?$|increas|gr[eo]w|ris(?:e|ing)|rose$)/;
const BAISSE =
  /^(?:baiss|recul|dimin|redui|reduc|chut|perd|perte|declin|repli|decreas|f[ae]ll|drop|lower|los[ets])/;
const NOMBRE = `(?:\\d|(?:${NOMBRE_EN_LETTRES})(?!\\p{L}))`;
const RE_INTERVALLE_AVANT = new RegExp(
  `(?<!\\p{L})${NOMBRE}[\\d.,]*(?: ?[\\p{L}%€]+)? (?:à|a|ou|et|voire|to|or|and) (?:de |d')?$`,
  "u",
);
const RE_INTERVALLE_APRES = new RegExp(`^ ?(?:à|ou|voire|to|or) (?:de |d')?${NOMBRE}`, "u");
/** Le nombre lu n'est que la fin d'un autre : « un million deux cents euros », « 1'200 euros ». */
const RE_NOMBRE_COUPE =
  /(?:\d|(?<!\p{L})(?:un|une|cents?|mille|milliers?|millions?|milliards?))[ '’:_-]?$/u;
const RE_PERIODE =
  /^ ?(?:l'|le |la |les |tous les |toutes les |à l'|à la |au )(?:ans?|année|mois|semaine|jours?|journée|heure|trimestre|semestre|unité|pièce|tonne|kilo|mètre|m²)(?!\p{L})/u;

/** Qualificatifs d'un morceau de phrase, dans l'ordre. `pres` : bout du morceau qui touche le nombre. */
function qualificatifsDe(morceau: string, pres: "debut" | "fin", sens: boolean): string[] {
  const jetons = [...morceau.matchAll(/\p{L}+|[^\p{L}\d\s]/gu)];
  const mots = jetons.filter((j) => /\p{L}/u.test(j[0]));
  const voisins = new Set(pres === "debut" ? mots.slice(0, 5) : mots.slice(-5));
  const sortie: string[] = [];
  jetons.forEach((j, i) => {
    const mot = sansAccents(j[0]);
    if (/^\p{L}/u.test(mot)) {
      if (mot === "par") sortie.push(`par ${jetons[i + 1]?.[0] ?? ""}`);
      else if (mot === "sur" || mot === "sous") {
        if (voisins.has(j)) sortie.push(mot);
      } else if (QUALIFICATIF.test(mot)) sortie.push(mot);
      else if (sens && HAUSSE.test(mot)) sortie.push("hausse");
      else if (sens && BAISSE.test(mot)) sortie.push("baisse");
      return;
    }
    if (/[.,;:!?'"’‘«»“”()[\]%€]/.test(mot)) return;
    // Le trait d'union d'un mot composé n'est pas un signe ; tout autre tiret, ou symbole, en est un.
    const [g, d] = [morceau[j.index - 1] ?? "", morceau[j.index + 1] ?? ""];
    if (/[-\u2010\u2011]/.test(mot) && /\p{L}/u.test(g) && /\p{L}/u.test(d)) return;
    sortie.push(mot.replace(/[\u2010-\u2015\u2212]/, "-"));
  });
  return sortie;
}

/** Tout ce qui, dans la même phrase, change le sens du nombre écrit entre `debut` et `fin`. */
function contexteDuNombre(
  texte: string,
  debut: number,
  fin: number,
  sens: boolean,
): { readonly avant: string[]; readonly apres: string[] } {
  const tete = texte.slice(0, debut);
  const suite = texte.slice(fin);
  const avant = tete.slice(debutDePhrase(tete));
  const apres = suite.slice(0, resteDePhrase(suite));
  return {
    avant: [
      ...qualificatifsDe(avant, "fin", sens),
      ...(RE_INTERVALLE_AVANT.test(avant) ? ["intervalle"] : []),
      ...(RE_NOMBRE_COUPE.test(avant) ? ["coupé"] : []),
    ],
    apres: [
      ...qualificatifsDe(apres, "debut", sens),
      ...(RE_INTERVALLE_APRES.test(apres) ? ["intervalle"] : []),
      ...(RE_PERIODE.exec(apres) ?? []),
      // Une question n'affirme rien.
      ...(/^ ?\?/.test(suite.slice(apres.length)) ? ["?"] : []),
    ],
  };
}

/**
 * Nombres notables et années d'un texte absents de tous les extraits, même écrits autrement. Un nombre
 * écrit autrement n'est rapproché que si la mesure ET ce qui la qualifie dans sa phrase (signe,
 * comparateur, négation, période, hausse ou baisse) sont les mêmes des deux côtés. Règle UNIQUE du
 * collecteur et du vérificateur. Une année admise (celle de la publication) n'est pas comptée.
 */
export function nombresSansEquivalent(
  texte: string,
  extraits: ReadonlyArray<string>,
  anneesAdmises: ReadonlySet<number>,
): NombreTrouve[] {
  const cles = new Set(extraits.flatMap((x) => nombresSitues(x).map((n) => n.cle)));
  const lisible = enPlace(texte);
  const mesures = mesuresDe(lisible);
  const visibles = extraits.map((x) => {
    const t = texteVisible(x);
    return { texte: t, mesures: mesuresDe(t) };
  });
  const contexte = (t: string, m: Mesure) =>
    JSON.stringify(contexteDuNombre(t, m.debut, m.fin, true));
  return nombresSitues(texte).filter((n) => {
    if (cles.has(n.cle)) return false;
    if (n.annee ? anneesAdmises.has(n.valeur) : !n.notable) return false;
    // « huit PME sur dix » se lit d'un bloc : jamais rapproché sur son seul premier nombre.
    if (n.cle.startsWith("txt:") && /\ssur\s/.test(n.cle)) return true;
    const m = mesures.find((x) => x.debut === n.position);
    if (m === undefined) return true;
    const attendu = contexte(lisible, m);
    return !visibles.some((v) =>
      v.mesures.some((x) => memeMesure(m, x) && contexte(v.texte, x) === attendu),
    );
  });
}

interface Jeton {
  readonly debut: number;
  readonly fin: number;
  readonly brut: string;
  readonly mesure?: Mesure;
}

/** Suite des mesures, mots, nombres et signes d'un texte : rien n'est ignoré, sauf les espaces. */
function jetonsDe(texte: string): Jeton[] {
  const sortie: Jeton[] = [];
  const mots = (debut: number, fin: number) => {
    for (const m of texte.slice(debut, fin).matchAll(/\p{L}+|\d+(?:[.,]\d+)*|\S/gu))
      sortie.push({
        debut: debut + m.index,
        fin: debut + m.index + m[0].length,
        brut: m[0],
      });
  };
  let position = 0;
  for (const m of mesuresDe(texte)) {
    mots(position, m.debut);
    sortie.push({ debut: m.debut, fin: m.fin, brut: texte.slice(m.debut, m.fin), mesure: m });
    position = m.fin;
  }
  mots(position, texte.length);
  return sortie;
}

const memeJeton = (a: Jeton, b: Jeton): boolean =>
  a.brut === b.brut ||
  (a.mesure !== undefined && b.mesure !== undefined && memeMesure(a.mesure, b.mesure));

/**
 * La valeur annoncée figure-t-elle dans l'extrait, telle quelle ou écrite autrement ? Son nombre, son
 * unité et tous ses autres mots doivent s'y toucher, dans le même ordre, et rien d'autre dans la phrase
 * de l'extrait ne doit qualifier le nombre sans que la valeur le dise (échec fermé).
 */
export function valeurDansExtrait(valeur: string, extrait: string): boolean {
  const v = jetonsDe(texteVisible(valeur));
  const texte = texteVisible(extrait);
  const e = jetonsDe(texte);
  if (v.length === 0) return false;
  return e.some((premier, i) => {
    if (!v.every((j, k) => e[i + k] !== undefined && memeJeton(j, e[i + k]!))) return false;
    const c = contexteDuNombre(texte, premier.debut, e[i + v.length - 1]!.fin, false);
    return c.avant.length + c.apres.length === 0;
  });
}
