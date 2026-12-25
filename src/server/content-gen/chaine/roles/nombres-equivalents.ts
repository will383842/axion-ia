/**
 * Un MÊME nombre écrit autrement : « 60 jours » et « soixante jours », « 12 % » et « 12 pour cent »,
 * « 1 200 € » et « 1200 euros ». Module pur, employé par le collecteur en DERNIER recours, quand la
 * comparaison littérale a échoué. Deux mesures ne sont égales que si la valeur ET l'unité le sont ; un
 * nombre sans unité reconnue n'est jamais rapproché (échec fermé).
 */

import { nombresSitues } from "./nombres";
import { contientSansCouperNombre, texteVisible } from "./comparaison-souple";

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

/** Vrai si le nombre situé en `position` est une quantité (« 2 000 entreprises »), pas une année. */
function estQuantite(texte: string, mesures: ReadonlyArray<Mesure>, position: number): boolean {
  const m = mesures.find((x) => x.debut === position);
  if (!m) return false;
  if (m.milliers) return true;
  return (
    m.unite !== "" &&
    m.unite !== "sur" &&
    !/(?:en|depuis|année|années|fin|début|exercice|dès|et|à) $/.test(
      texte.slice(Math.max(0, position - 10), position),
    )
  );
}

/** Années citées par un texte, quantités exclues. */
export function anneesCitees(texte: string): number[] {
  const t = enPlace(texte);
  const mesures = mesuresDe(t);
  return nombresSitues(texte)
    .filter((n) => n.annee && !estQuantite(t, mesures, n.position))
    .map((n) => n.valeur);
}

/**
 * Nombres de l'énoncé absents de l'extrait, même écrits autrement (règle du collecteur : nombres
 * notables et années, sauf l'année de publication). Vide = rien d'inventé.
 */
export function nombresHorsExtrait(enonce: string, extrait: string, anPublication: number): number {
  const dansExtrait = new Set(nombresSitues(extrait).map((n) => n.cle));
  const mesuresExtrait = mesuresDe(texteVisible(extrait));
  const mesuresEnonce = mesuresDe(enPlace(enonce));
  return nombresSitues(enonce).filter((n) => {
    if (dansExtrait.has(n.cle)) return false;
    if (n.annee ? n.valeur === anPublication : !n.notable) return false;
    // « huit PME sur dix » se lit d'un bloc : jamais rapproché sur son seul premier nombre.
    if (n.cle.startsWith("txt:") && /\ssur\s/.test(n.cle)) return true;
    const m = mesuresEnonce.find((x) => x.debut === n.position);
    return m === undefined || !mesuresExtrait.some((x) => memeMesure(m, x));
  }).length;
}

/** La valeur annoncée figure-t-elle dans l'extrait, telle quelle ou écrite autrement (même unité) ? */
export function valeurDansExtrait(valeur: string, extrait: string): boolean {
  const v = texteVisible(valeur);
  const e = texteVisible(extrait);
  if (contientSansCouperNombre(e, v)) return true;
  const mesures = mesuresDe(v);
  const presentes = mesuresDe(e);
  if (mesures.length === 0 || !mesures.every((m) => presentes.some((p) => memeMesure(m, p)))) {
    return false;
  }
  // Les autres mots de la valeur (« plus de », « environ », « ouvrés ») doivent être dans l'extrait.
  let reste = v;
  for (const m of [...mesures].reverse())
    reste = `${reste.slice(0, m.debut)} ${reste.slice(m.fin)}`;
  if (/\d/.test(reste)) return false;
  const motsExtrait = new Set(e.match(/\p{L}+/gu) ?? []);
  return (reste.match(/\p{L}+/gu) ?? []).every((mot) => motsExtrait.has(mot));
}
