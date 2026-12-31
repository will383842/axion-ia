/**
 * Un MÊME nombre écrit autrement : « 60 jours » et « soixante jours », « 12 % » et « 12 pour cent »,
 * « 1 200 € » et « 1200 euros ». Module pur, employé par le collecteur et le vérificateur en DERNIER
 * recours, quand la comparaison littérale a échoué. Deux mesures ne sont égales que si la valeur ET l'unité le sont ; un
 * nombre sans unité reconnue n'est jamais rapproché. Et le rapprochement n'a lieu que dans une phrase
 * SIMPLE (`phraseSimple`) : une seule forme admise, tout le reste est refusé (échec fermé).
 */

import { portionsProuvees, valeurEnAnglais } from "./equivalents-anglais";
import { nombresSitues, type NombreTrouve } from "./nombres";
import { debutDePhrase, phraseEntiereDansPage, texteVisible } from "./comparaison-souple";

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
  texte
    .normalize("NFKC")
    .replace(/\s/g, " ")
    .replace(/[\u2018\u2019]/g, "'")
    .toLowerCase();

// ── Années ──────────────────────────────────────────────────────────────────────────────────────

const sansAccents = (t: string): string => t.normalize("NFD").replace(/\p{M}/gu, "");
/** Mots qui datent : suivis d'un nombre, même avec « de », ils annoncent une année. */
const DOCUMENT_OU_PERIODE =
  "n°|millesimes?|articles?|rapports?|enquetes?|barometres?|etudes?|sondages?|observatoires?|panoramas?|recensements?|lois?|decrets?|ordonnances?|reglements?|directives?|editions?|versions?|guides?|bilans?|exercices?|annees?|ans?|mois|trimestres?|semestres?|rentree|saisons?|ete|hiver|automne|printemps|noel|fin|debut|mi|depuis|des|en|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|donnees|statistiques|chiffres|comptes|resultats?|plans?|programmes?";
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
 * Vrai si le nombre en `position` est une quantité, pas une année : écrit avec un séparateur de milliers
 * et suivi d'une unité connue que rien ne désigne comme datée (« millésime 2 019 » reste une année), ou suivi aussitôt d'un montant ou d'un pourcentage que rien ne désigne comme daté. Dans le doute : année.
 */
function estQuantite(brut: string, position: number): boolean {
  const texte = enPlace(brut);
  const avant = sansAccents(texte.slice(Math.max(0, position - 60), position));
  const mesure = mesuresDe(texte).find((x) => x.debut === position);
  if (mesure?.milliers && mesure.unite !== "")
    return /[%€]/.test(mesure.unite) || !CONTEXTE_ANNEE.test(avant);
  const unite =
    /^\d{4} ?(?:(%|pour ?cents?)|k€|m€|md€|€|euros?|millions?|milliards?)(?!\p{L})/u.exec(
      texte.slice(position),
    );
  if (!unite) return false;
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

// ── Phrase simple : la seule où un nombre écrit autrement est rapproché ─────────────────────────

/**
 * Mots (sans accents) qui changent, ou peuvent changer, le sens du nombre : un seul dans la phrase et le
 * rapprochement est refusé. Seconde barrière : la première est la forme imposée par `RE_SUJET_VERBE`.
 */
const MOT_INTERDIT = new RegExp(
  `^(?:${[
    // Autre nombre, écrit en lettres.
    `${MOTS}|une?|demie?s?|moitie|tiers|quarts?|(?:diz|quinz|vingt|trent|quarant|cinquant|soixant|cent)aines?|milliers?|millions?|milliards?|doubl\\w*|tripl\\w*`,
    // Comparaison, borne, fourchette.
    "plus|moins|davantage|min|max|mini|maxi|minim\\w*|maxim\\w*|jusqu|superieur\\w*|inferieur\\w*|dela|deca|dessus|dessous|depass\\w*|exced\\w*",
    "plafon\\w*|plancher|seuils?|barre|cap|limit\\w*|entre|partir|fourchette|intervalle|tranches?|ecarts?|differen\\w*|compar\\w*|mieux|meilleur\\w*|pire|bas\\w*|haut\\w*",
    // Approximation, moyenne.
    "environ|env|presque|quasi\\w*|pres|proches?|autour|approx\\w*|ordre|peu|quelques?|certain\\w*|plusieurs|peine|voire|frol\\w*|approch\\w*|avoisin\\w*|estim\\w*|moyen\\w*|median\\w*",
    // Négation, restriction, erreur.
    "n|ne|pas|non|aucun\\w*|jamais|ni|nul\\w*|guere|rien|sans|hors|sauf|except\\w*|seul\\w*|faux|fausse\\w*|inexact\\w*|erron\\w*|erreurs?|mythe|rumeur|idees?|croyance|pretend\\w*|contraire\\w*",
    // Hypothèse, but, propos rapporté.
    "si|que|qu|qui|dont|ou|quand|lorsque?|selon|objectifs?|cibles?|but|vise\\w*|hypothese\\w*|prev\\w*|projete\\w*|projection\\w*|suppos\\w*|eventuel\\w*|theori\\w*|potentiel\\w*|possible\\w*|probable\\w*|souhait\\w*|propos\\w*|envisag\\w*|recommand\\w*|conseill\\w*|ideal\\w*|attendu\\w*|espere\\w*",
    // Évolution, moment.
    "hauss\\w*|augment\\w*|progress\\w*|croi\\w*|accroi\\w*|baiss\\w*|recul\\w*|dimin\\w*|redui\\w*|reduc\\w*|chut\\w*|evolu\\w*|vari\\w*|ramen\\w*|allong\\w*|raccourc\\w*|prolong\\w*|report\\w*",
    "ancien\\w*|nouve\\w*|preced\\w*|initial\\w*|origin\\w*|futur\\w*|prochain\\w*|actuel\\w*|desormais|auparavant|avant|apres|fin|debut|jadis|hier|demain",
    // Base ou période.
    "ht|ttc|brut\\w*|nets?|nettes?|centimes?|francs?|par|sur|sous|chaque|ouvres?|ouvrables?|calendaires?|mensuel\\w*|annuel\\w*|trimestr\\w*|semestr\\w*|hebdomadaire\\w*|quotidien\\w*|journali\\w*|horaires?|jours?|journees?|mois|ans?|annees?|semaines?|heures?",
  ].join("|")})$`,
);

/** « Le délai de paiement est de » : un sujet sans ponctuation ni chiffre, un verbe qui affirme au présent. */
const RE_SUJET_VERBE =
  /^((?:(?:le|la|les) |l')\p{L}[\p{L}' -]*?) (?:(?:est|sont) (?:de|(?:fixée?s?|égale?s?|égaux) à)|s'élève(?:nt)? à|s'établi(?:t|ssent) à|atteint|atteignent|représente(?:nt)?|porte(?:nt)? sur|dure(?:nt)?|coûte(?:nt)?) $/u;
/** Rien après le nombre, ou un complément « des ventes » ; puis un point. */
const RE_COMPLEMENT = /^( (?:des |du |de |d')\p{L}[\p{L}' -]*)?\.(?=\s|\uE000|$)/u;

interface PhraseSimple {
  readonly phrase: string;
  readonly sujet: string;
  readonly complement: string;
}

/**
 * La phrase autour du nombre écrit entre `debut` et `fin`, si elle est SIMPLE : « sujet, verbe au présent,
 * nombre, complément éventuel, point », sans autre nombre ni mot interdit. Sinon `null` : on ne cherche
 * pas à reconnaître les tournures dangereuses, on n'admet que celle-ci.
 */
function phraseSimple(texte: string, debut: number, fin: number): PhraseSimple | null {
  const tete = texte.slice(0, debut);
  const d = debutDePhrase(tete);
  // Une question ou un point-virgule juste avant peut changer le sens de la phrase.
  if (d > 0 && !/[.\uE000]/.test(tete[d - 1]!)) return null;
  const sujet = RE_SUJET_VERBE.exec(tete.slice(d).trimStart())?.[1];
  const suite = RE_COMPLEMENT.exec(texte.slice(fin));
  if (sujet === undefined || suite === null) return null;
  const complement = suite[1] ?? "";
  const mots = sansAccents(`${sujet}${complement}`).match(/\p{L}+/gu) ?? [];
  if (mots.some((m) => MOT_INTERDIT.test(m))) return null;
  return { phrase: texte.slice(d, fin + suite[0].length).trim(), sujet, complement };
}

/**
 * Nombres notables et années d'un texte absents de tous les extraits. Un nombre écrit autrement n'est
 * rapproché que si le texte et l'extrait disent la MÊME phrase simple (même sujet, même mesure, même
 * complément) et si `pages` la porte en entier : un extrait coupé ne cache rien. Règle UNIQUE du
 * collecteur et du vérificateur. Une année admise (celle de la publication) n'est pas comptée.
 */
export function nombresSansEquivalent(
  texte: string,
  extraits: ReadonlyArray<string>,
  anneesAdmises: ReadonlySet<number>,
  pages: ReadonlyArray<string>,
): NombreTrouve[] {
  const cles = new Set(extraits.flatMap((x) => nombresSitues(x).map((n) => n.cle)));
  const lisible = enPlace(texte);
  const mesures = mesuresDe(lisible);
  // Date, durée ou norme lue sur une page anglaise : ses nombres sont prouvés.
  const prouvees = portionsProuvees(texte, extraits, pages);
  return nombresSitues(texte).filter((n) => {
    if (cles.has(n.cle)) return false;
    // Un nombre en lettres (« txt: ») doit tenir TOUT ENTIER dans la portion (« trois … sur dix » non).
    const longueur = n.cle.startsWith("txt:") ? n.cle.length - 4 : 1;
    if (prouvees.some((p) => n.position >= p.debut && n.position + longueur <= p.fin)) return false;
    if (n.annee ? anneesAdmises.has(n.valeur) : !n.notable) return false;
    const m = mesures.find((x) => x.debut === n.position);
    const attendue = m && phraseSimple(lisible, m.debut, m.fin);
    if (!m || !attendue) return true;
    return !extraits.some((extrait) => {
      const t = texteVisible(extrait);
      return mesuresDe(t).some((x) => {
        const lue = memeMesure(m, x) ? phraseSimple(t, x.debut, x.fin) : null;
        return (
          lue !== null &&
          lue.sujet === attendue.sujet &&
          lue.complement === attendue.complement &&
          pages.some((p) => phraseEntiereDansPage(lue.phrase, p))
        );
      });
    });
  });
}

/**
 * La valeur annoncée, écrite autrement, est-elle celle de l'extrait ? Il faut une phrase simple, entière
 * dans la page, dont la valeur reprend la mesure et tout le complément, et dont l'énoncé reprend le sujet
 * mot pour mot (« coût moyen » n'est pas « coût médian »).
 */
export function valeurDansExtrait(
  valeur: string,
  extrait: string,
  enonce: string,
  page: string,
): boolean {
  if (valeurEnAnglais(valeur, extrait)) return true;
  const v = texteVisible(valeur);
  const [m, ...autres] = mesuresDe(v);
  if (m === undefined || m.debut !== 0 || autres.length > 0) return false;
  const t = texteVisible(extrait);
  const dit = ` ${texteVisible(enonce)} `;
  return mesuresDe(t).some((x) => {
    const lue = memeMesure(m, x) ? phraseSimple(t, x.debut, x.fin) : null;
    return (
      lue !== null &&
      lue.complement === v.slice(m.fin) &&
      dit.includes(` ${lue.sujet} `) &&
      phraseEntiereDansPage(lue.phrase, page)
    );
  });
}
